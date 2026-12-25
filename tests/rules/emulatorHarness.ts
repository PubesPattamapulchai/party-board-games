import { initializeTestEnvironment, type RulesTestContext } from '@firebase/rules-unit-testing';
import rulesFile from '../../firebase.rules.json';
import type { RulesActor, RulesHarness } from './harness';

/** Used by "npm run test:rules", which starts the Firebase emulator and passes its address on. */
export async function createEmulatorHarness(): Promise<RulesHarness> {
  const environment = await initializeTestEnvironment({
    // Projects named demo-* can never reach a real Firebase project.
    projectId: 'demo-party-board-games',
    database: { rules: JSON.stringify(rulesFile) },
  });

  const actor = (context: RulesTestContext): RulesActor => {
    const at = (path: string) => context.database().ref(path);
    return {
      get: async (path) => {
        const snapshot = await at(path).once('value');
        return snapshot.val() as unknown;
      },
      set: async (path, value) => { await at(path).set(value); },
      update: async (path, values) => { await at(path).update(values); },
    };
  };

  return {
    reset: (seed) =>
      environment.withSecurityRulesDisabled(async (context) => {
        await context.database().ref().set(seed);
      }),
    as: (uid) =>
      actor(uid === null ? environment.unauthenticatedContext() : environment.authenticatedContext(uid)),
    close: () => environment.cleanup(),
  };
}
