import test from 'node:test';
import assert from 'node:assert/strict';
import { getCrowdMeter, getServiceTheme } from './serviceTheme';

test('getServiceTheme assigns exact Campus Ticket accents and cycles new services', () => {
  assert.equal(getServiceTheme({ id: 'admin_office', code: 'ADM', name: 'Admin Office' }).id, 'violet');
  assert.equal(getServiceTheme({ id: 'library', code: 'LIB', name: 'Library' }).id, 'teal');
  assert.equal(getServiceTheme({ id: 'laboratory', code: 'LAB', name: 'Laboratory' }).id, 'orange');
  assert.equal(getServiceTheme({ id: 'cafeteria', code: 'CAF', name: 'Cafeteria' }).id, 'coral');

  const extra0 = getServiceTheme({ id: 'hostel_desk', code: 'HST', name: 'Hostel Desk' }, 0);
  const extra1 = getServiceTheme({ id: 'exam_cell', code: 'EXM', name: 'Exam Cell' }, 1);
  assert.notEqual(extra0.id, extra1.id);
  assert.ok(!['violet', 'teal', 'orange', 'coral'].includes(extra0.id));
});

test('getCrowdMeter maps waiting load per open counter to closed, low, medium, and busy', () => {
  assert.equal(getCrowdMeter(5, 0).level, 'closed');
  assert.equal(getCrowdMeter(0, 2).level, 'low');
  assert.equal(getCrowdMeter(4, 2).level, 'low');
  assert.equal(getCrowdMeter(6, 2).level, 'medium');
  assert.equal(getCrowdMeter(10, 2).level, 'medium');
  assert.equal(getCrowdMeter(11, 2).level, 'busy');
});
