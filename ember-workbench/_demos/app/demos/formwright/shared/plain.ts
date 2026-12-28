// A plain copy of a model, for the JSON next to the form. The tracked fields of a class are getters
// of its prototype, so the copy takes a list of names.
export const pick = <T extends object, K extends keyof T>(model: T, ...keys: K[]): Pick<T, K> =>
  Object.fromEntries(keys.map(key => [key, model[key]])) as Pick<T, K>
