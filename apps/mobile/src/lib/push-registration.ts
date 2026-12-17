// Store registration IDs only. A previous ID must survive a failed rotation
// so that the next refresh or sign-out can retry removing it.
export type RegistrationStore = {
  save: (ids: string[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function registrationIds(value: string | null): string[] {
  if (value === null) return [];
  const ids = value.split(',');
  if (!ids.every(id => uuid.test(id))) throw Error('Invalid push registration');
  return [...new Set(ids)];
}

export async function replaceRegistration(
  store: RegistrationStore,
  previous: string[],
  current: string | null,
) {
  const retained = current ? [current] : [];
  const retired = previous.filter(id => id !== current);
  if (current && !previous.includes(current)) {
    try {
      await store.save([current, ...retired]);
    } catch (error) {
      // Do not leave a newly registered token active after a local write failure.
      await store.remove(current);
      throw error;
    }
  }
  for (const id of retired) await store.remove(id);
  if (retired.length) await store.save(retained);
}
