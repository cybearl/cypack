/**
 * A function notified of a store's state transitions, along with the last state it was notified of.
 */
export type ObservableStoreListener<T extends object> = (next: Readonly<T>, previous: Readonly<T>) => void

/**
 * A minimal observable state container, holding one state object that is replaced (never mutated)
 * on each change and notifying its subscribers, subclass it to add domain-specific helpers.
 */
export default class ObservableStore<T extends object> {
    /**
     * The current state, only ever replaced, so a reference to it never changes under its holder.
     */
    private _state: Readonly<T>

    /**
     * The subscribers, each mapped to the last state it was notified of.
     */
    private _listeners = new Map<ObservableStoreListener<T>, Readonly<T>>()

    /**
     * Creates the store around a shallow copy of its starting state.
     * @param initialState The state the store starts from.
     */
    constructor(initialState: T) {
        this._state = { ...initialState }
    }

    /**
     * Notifies the subscribers of the current state, each along with the last state it was notified of,
     * a listener calling `set` is fine, every subscriber still ends up notified of each change once.
     * @param force Whether to also notify the subscribers already notified of the current state.
     */
    private _notify(force: boolean) {
        const errors: unknown[] = []

        // Iterating over a copy leaves out the listeners subscribed meanwhile
        for (const [listener] of [...this._listeners]) {
            const previous = this._listeners.get(listener)

            // Unsubscribed meanwhile, or already notified by a "set" called from an earlier listener
            if (previous === undefined || (!force && previous === this._state)) continue

            const next = this._state
            this._listeners.set(listener, next)

            try {
                listener(next, previous)
            } catch (error) {
                errors.push(error)
            }
        }

        if (errors.length === 1) throw errors[0]
        if (errors.length > 1) throw new AggregateError(errors, "Several store listeners threw")
    }

    /**
     * Reads the current state, to be replaced through `set` rather than mutated.
     * @returns The current state.
     */
    get(): Readonly<T> {
        return this._state
    }

    /**
     * Merges a patch into the state and notifies the subscribers, unless every patched field
     * already holds that value, a throwing listener doesn't stop the others, its error is rethrown after.
     * @param patch The fields to change.
     */
    set(patch: Partial<T>) {
        const hasChanged = (Object.keys(patch) as (keyof T)[]).some(key => !Object.is(patch[key], this._state[key]))
        if (!hasChanged) return

        this._state = { ...this._state, ...patch }
        this._notify(false)
    }

    /**
     * Notifies every subscriber of the current state even though it didn't change (e.g. to re-broadcast it).
     */
    emit() {
        this._notify(true)
    }

    /**
     * Subscribes to the state transitions, starting from the current state (subscribing an already
     * subscribed listener again changes nothing).
     * @param listener The function called with each new state and the last state it was notified of.
     * @returns A function that removes the subscription.
     */
    subscribe(listener: ObservableStoreListener<T>): () => void {
        if (!this._listeners.has(listener)) this._listeners.set(listener, this._state)

        return () => {
            this._listeners.delete(listener)
        }
    }
}
