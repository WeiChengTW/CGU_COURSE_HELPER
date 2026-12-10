(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CGUCourseSchedule = api;
  }
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  // The school API numbers WEEK from Sunday = 1.  The overlay uses the more
  // convenient Monday = 1 ... Sunday = 7 convention.
  function schoolWeekToMondayFirst(value) {
    const number = Number(String(value).trim());
    if (!Number.isInteger(number) || number < 1 || number > 7) return null;
    return number === 1 ? 7 : number - 1;
  }

  function dayFrom(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === "number" || /^\s*\d+\s*$/.test(String(value))) {
      return schoolWeekToMondayFirst(value);
    }

    const text = String(value).trim();
    const match = text.match(/(?:WEEK|週|星期|周)\s*[=:：]?\s*([1-7])/i);
    if (match) return schoolWeekToMondayFirst(match[1]);

    const chinese = text.match(/[一二三四五六日天]/);
    if (!chinese) return null;
    const index = "一二三四五六".indexOf(chinese[0]);
    return index >= 0 ? index + 1 : 7;
  }

  function periodFrom(value) {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "number" && Number.isInteger(value)) {
      return value >= 1 && value <= 99 ? value : null;
    }
    const text = String(value).trim();
    const match = text.match(/(?:第\s*)?(\d{1,2})/);
    if (!match) return null;
    const period = Number(match[1]);
    return period >= 1 && period <= 99 ? period : null;
  }

  function rangeFrom(start, end) {
    const first = periodFrom(start);
    const last = periodFrom(end === undefined ? start : end);
    if (first === null || last === null) return null;
    return first <= last
      ? { start: first, end: last }
      : { start: last, end: first };
  }

  function addSlot(slots, day, start, end) {
    const normalizedDay = dayFrom(day);
    const range = rangeFrom(start, end);
    if (normalizedDay === null || !range) return;
    slots.push({ day: normalizedDay, start: range.start, end: range.end });
  }

  function addNormalizedSlot(slots, day, start, end) {
    const normalizedDay = Number(day);
    const range = rangeFrom(start, end);
    if (!Number.isInteger(normalizedDay) || normalizedDay < 1 || normalizedDay > 7 || !range) return;
    slots.push({ day: normalizedDay, start: range.start, end: range.end });
  }

  function keyValueObject(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return value;
  }

  function parsePeriodText(value, slots, defaultDay) {
    if (value === null || value === undefined) return;
    const text = String(value).trim();
    if (!text) return;

    // Examples from page text include "二 3-4", "週二第3-4節", and
    // "WEEK=2,S_PTIME=3,E_PTIME=4".
    const keyValues = {};
    const pairPattern = /([A-Z_]+)\s*[=:：]\s*([^,;|\s]+)/gi;
    let pair;
    while ((pair = pairPattern.exec(text))) keyValues[pair[1].toUpperCase()] = pair[2];
    const day = dayFrom(
      keyValues.WEEK || keyValues.CWEEKNAME || keyValues.WEEKDAY || defaultDay || text,
    );
    const explicitStart =
      keyValues.S_PTIME || keyValues.START || keyValues.STARTTIME || keyValues.BEGINSEC;
    const explicitEnd = keyValues.E_PTIME || keyValues.END || keyValues.ENDTIME || keyValues.ENDSEC;
    if (day !== null && (explicitStart || explicitEnd)) {
      addNormalizedSlot(slots, day, explicitStart || explicitEnd, explicitEnd || explicitStart);
      return;
    }

    const periods = text.match(/(?:第\s*)?(\d{1,2})\s*(?:[-~至到]\s*(?:第\s*)?(\d{1,2}))?/);
    if (day !== null && periods) addNormalizedSlot(slots, day, periods[1], periods[2] || periods[1]);
  }

  function parseTimeList(value, slots) {
    if (value === null || value === undefined || value === "") return;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return;
      try {
        const decoded = JSON.parse(trimmed);
        if (decoded !== value) {
          parseTimeList(decoded, slots);
          return;
        }
      } catch (_) {
        // A plain API query-string-like value is handled below.
      }
      parsePeriodText(trimmed, slots);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((entry) => parseTimeList(entry, slots));
      return;
    }
    const object = keyValueObject(value);
    const day = object.WEEK ?? object.CWEEKNAME ?? object.WEEKDAY ?? object.day;
    const start =
      object.S_PTIME ?? object.START_PERIOD ?? object.start ?? object.BEGINSEC ?? object.STARTSEC;
    const end = object.E_PTIME ?? object.END_PERIOD ?? object.end ?? object.ENDSEC;
    if (day !== undefined && (start !== undefined || end !== undefined)) {
      addSlot(slots, day, start ?? end, end ?? start);
      return;
    }
    parsePeriodText(JSON.stringify(object), slots);
  }

  function parseMask(value, slots) {
    if (value === null || value === undefined || value === "") return;
    if (Array.isArray(value)) {
      value.forEach((entry) => parseMask(entry, slots));
      return;
    }
    const text = String(value).trim();
    if (!text) return;
    // CTIMEMASK is also published as a human-readable list such as
    // "一 3-3;四 3-4".  Parse each meeting independently so the second and
    // later days are retained.
    if (/[;；]/.test(text)) {
      text.split(/[;；]+/).forEach((part) => parsePeriodText(part, slots));
      return;
    }
    if (/\D/.test(text.replace(/[01]/g, ""))) {
      parsePeriodText(text, slots);
      return;
    }

    // Some API responses flatten seven Sunday-first day groups into one bit
    // string.  CGU's period grid uses thirteen slots per day.  Accept 14 as
    // well because one export includes a leading sentinel bit.
    for (const width of [13, 14]) {
      if (text.length !== width * 7) continue;
      for (let schoolDay = 1; schoolDay <= 7; schoolDay += 1) {
        const group = text.slice((schoolDay - 1) * width, schoolDay * width);
        for (let offset = 0; offset < group.length; offset += 1) {
          if (group[offset] !== "1") continue;
          const period = width === 14 ? offset : offset + 1;
          if (period >= 1) addSlot(slots, schoolDay, period, period);
        }
      }
      return;
    }

    // A compact mask is also seen as semicolon-separated day/range tokens.
    text.split(/[;,|/]+/).forEach((part) => parsePeriodText(part, slots));
  }

  function parseSlots(course) {
    const slots = [];
    if (course === null || course === undefined) return slots;

    if (typeof course === "string") {
      parseTimeList(course, slots);
      return uniqueSlots(slots);
    }
    if (Array.isArray(course)) {
      parseTimeList(course, slots);
      return uniqueSlots(slots);
    }

    const object = keyValueObject(course);
    if (Array.isArray(object.slots)) {
      object.slots.forEach((entry) => {
        const value = keyValueObject(entry);
        addNormalizedSlot(slots, value.day, value.start, value.end);
      });
    }
    if (object.PTIMELIST !== undefined) parseTimeList(object.PTIMELIST, slots);
    if (object.ptimeList !== undefined) parseTimeList(object.ptimeList, slots);
    if (object.CTIMEMASK !== undefined) parseMask(object.CTIMEMASK, slots);
    if (object.ctimeMask !== undefined) parseMask(object.ctimeMask, slots);

    // A single API schedule record can arrive without a PTIMELIST wrapper.
    const hasDirectTime =
      object.WEEK !== undefined || object.CWEEKNAME !== undefined || object.WEEKDAY !== undefined;
    if (hasDirectTime) parseTimeList(object, slots);
    if (object.schedule !== undefined) parseTimeList(object.schedule, slots);
    if (object.time !== undefined) parseTimeList(object.time, slots);
    return uniqueSlots(slots);
  }

  function uniqueSlots(slots) {
    const seen = new Set();
    return slots
      .filter((slot) => slot && Number.isInteger(slot.day) && Number.isInteger(slot.start) && Number.isInteger(slot.end))
      .filter((slot) => {
        const key = `${slot.day}:${slot.start}:${slot.end}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.day - b.day || a.start - b.start || a.end - b.end);
  }

  function termOf(course) {
    if (!course || typeof course !== "object") return null;
    const direct = course.term ?? course.TERM ?? course.semester ?? course.SEMESTER;
    if (direct !== undefined && direct !== null && String(direct).trim()) return String(direct).trim();
    const year = course.ACADMICYEAR ?? course.academicYear ?? course.YEAR;
    const semester = course.ACADMICTERM ?? course.academicTerm ?? course.TERMNO;
    if (year !== undefined && semester !== undefined) return `${year}-${semester}`;
    return null;
  }

  function coursesConflict(courseA, courseB) {
    const termA = termOf(courseA);
    const termB = termOf(courseB);
    if (termA !== null && termB !== null && termA !== termB) return false;
    const slotsA = parseSlots(courseA);
    const slotsB = parseSlots(courseB);
    return slotsA.some((a) =>
      slotsB.some((b) => a.day === b.day && a.start <= b.end && b.start <= a.end),
    );
  }

  return { parseSlots, coursesConflict };
});
