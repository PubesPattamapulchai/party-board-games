import { describe, expect, it } from 'vitest';
import { parseRoomPath, readRoomCodeInput } from '../../src/shared/utils/routes';

describe('parseRoomPath', () => {
  it.each([
    ['/room/AB2C', 'AB2C'],
    ['/room/AB2C/', 'AB2C'],
    ['/room/%E0%A4%A', null],
    ['/create', null],
    ['/room/', null],
  ])('%s gives %s', (path, code) => {
    expect(parseRoomPath(path)).toBe(code);
  });
});

describe('readRoomCodeInput', () => {
  it('accepts lower case and spaces around the code', () => {
    expect(readRoomCodeInput(' ab2c ')).toEqual({ code: 'AB2C' });
  });

  it.each([
    ['', 'รหัสห้องมี 4 ตัว'],
    ['AB', 'รหัสห้องมี 4 ตัว'],
    ['AB2CD', 'รหัสห้องมี 4 ตัว'],
    ['AB0C', 'รหัสห้องไม่มีเลข 0, 1 และตัว I, O'],
    ['ABlO', 'รหัสห้องไม่มีเลข 0, 1 และตัว I, O'],
    ['กขคง', 'รหัสห้องใช้ตัวอักษรอังกฤษและตัวเลขเท่านั้น'],
  ])('explains what is wrong with "%s"', (value, error) => {
    expect(readRoomCodeInput(value)).toEqual({ error });
  });
});
