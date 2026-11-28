import { describe, it, expect } from 'vitest';
import { contextFromSearch } from './context.js';

describe('chat context from the URL', () => {
  it.each([['?symbol=FPT', 'FPT'], ['?symbol=fpt', 'FPT'], ['', null], ['?symbol=', null], ['?symbol=<x>', null], ['?symbol=TOOLONG', null]])
  ('reads %j', (search, expected) => expect(contextFromSearch(search)).toBe(expected));
});
