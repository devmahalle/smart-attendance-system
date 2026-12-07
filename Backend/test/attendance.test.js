const assert = require('node:assert/strict');
const test = require('node:test');
const Attendance = require('../models/Attendance');

test('enforces one non-absent record per student, class, subject and day in MongoDB', () => {
  const dailyIndex = Attendance.schema.indexes().find(([key]) =>
    Object.keys(key).length === 4 &&
    key.studentId === 1 && key.classId === 1 && key.date === 1 && key.subjectCode === 1
  );
  assert.ok(dailyIndex);
  assert.equal(dailyIndex[1].unique, true);
  assert.deepEqual(dailyIndex[1].partialFilterExpression, {
    status: { $in: ['Present', 'Late', 'Excused'] },
  });
});

test('rejects an attendance record without student or class identity', () => {
  const errors = new Attendance().validateSync().errors;
  for (const field of ['studentId', 'studentName', 'classId']) {
    assert.equal(errors[field].kind, 'required');
  }
});
