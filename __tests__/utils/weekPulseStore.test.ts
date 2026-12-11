/**
 * Stage 5 contracts in utils/weekPulse: pulses never replay, the on-screen
 * flag notifies only on change, and an inbox request reaches the layout.
 */
import {
  emitWeekPulse,
  subscribeWeekPulse,
  setHomeStageVisible,
  isHomeStageVisible,
  requestOpenEventInbox,
  subscribeEventInboxRequests,
  __resetWeekPulseForTests,
} from '@/utils/weekPulse';

beforeEach(() => __resetWeekPulseForTests());

it('pulses are numbered and a listener only hears pulses fired after it subscribed', () => {
  emitWeekPulse({ region: 'screen', tone: 'warm' });
  const heard: number[] = [];
  const stop = subscribeWeekPulse((p) => heard.push(p.seq));
  emitWeekPulse({ region: null, tone: 'warm' });
  stop();
  emitWeekPulse({ region: 'lamp', tone: 'warm' });
  expect(heard).toEqual([2]);
});

it('a broken pulse listener does not stop the others', () => {
  const ok = jest.fn();
  subscribeWeekPulse(() => { throw new Error('boom'); });
  subscribeWeekPulse(ok);
  expect(() => emitWeekPulse({ region: 'window', tone: 'cold' })).not.toThrow();
  expect(ok).toHaveBeenCalledTimes(1);
});

it('an inbox request returns false with no layout listening, true when one is', () => {
  expect(requestOpenEventInbox()).toBe(false);
  const open = jest.fn();
  const stop = subscribeEventInboxRequests(open);
  expect(requestOpenEventInbox()).toBe(true);
  expect(open).toHaveBeenCalledTimes(1);
  stop();
  expect(requestOpenEventInbox()).toBe(false);
});

it('the on-screen flag round-trips', () => {
  expect(isHomeStageVisible()).toBe(false);
  setHomeStageVisible(true);
  expect(isHomeStageVisible()).toBe(true);
  setHomeStageVisible(false);
  expect(isHomeStageVisible()).toBe(false);
});
