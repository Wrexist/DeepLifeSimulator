/**
 * N3: Firebase Analytics initializes AFTER the player answers ATT.
 *
 * MON-4 changed the ATT task to only START the prompt and return at once, so
 * the orchestrator ran the Firebase task while the system alert could still be
 * up. `firebaseAnalyticsService.initialize()` reads `isUsageAnalyticsAllowed()`,
 * which treats an undetermined ATT status as "not allowed", so a player who had
 * opted in to usage analytics had collection switched off for the whole session.
 *
 * Source-level on purpose, like `bootErrorSurfacing`: the startup task lives
 * inside RootLayout's effect and cannot be exercised without mounting the whole
 * app. What is pinned is the shape: the task waits on the ATT gate before
 * initializing, and does so without holding the orchestrator (whose 4s task
 * timeout would otherwise log a false failure while the player reads the alert).
 */

import * as fs from 'fs';
import * as path from 'path';

const LAYOUT_PATH = path.resolve(__dirname, '..', '..', 'app', '_layout.tsx');
const source = fs.readFileSync(LAYOUT_PATH, 'utf8');

function taskBody(name: string): string {
  const start = source.indexOf(`'${name}',`);
  expect(start).toBeGreaterThan(-1);
  const end = source.indexOf('startupOrchestrator.addTask', start);
  expect(end).toBeGreaterThan(start);
  return source
    .slice(start, end)
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}

describe('Firebase Analytics startup waits for ATT (N3)', () => {
  const body = taskBody('Firebase Analytics');

  it('is registered after the ATT task', () => {
    expect(source.indexOf("'ATT Permission'")).toBeGreaterThan(-1);
    expect(source.indexOf("'Firebase Analytics'")).toBeGreaterThan(source.indexOf("'ATT Permission'"));
  });

  it('initializes only once the ATT gate has settled', () => {
    expect(body).toContain('waitForAttDecision()');
    const wait = body.indexOf('waitForAttDecision()');
    const init = body.indexOf('firebaseAnalyticsService.initialize()');
    expect(init).toBeGreaterThan(wait);
    // Chained on the gate, not called beside it.
    expect(body).toMatch(/waitForAttDecision\(\)\s*\.then\(\(\)\s*=>\s*firebaseAnalyticsService\.initialize\(\)\)/);
  });

  it('does not hold the orchestrator behind the prompt', () => {
    // A bare `await firebaseAnalyticsService.initialize()` (or awaiting the gate)
    // inside the timed task is either the race or a false 4s timeout.
    expect(body).not.toMatch(/await\s+firebaseAnalyticsService\.initialize\(\)/);
    expect(body).not.toMatch(/await\s+waitForAttDecision\(/);
    expect(body).toMatch(/void\s+waitForAttDecision\(\)/);
    expect(body).toContain('.catch(');
  });
});
