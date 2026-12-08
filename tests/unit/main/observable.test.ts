import { describe, expect, test, vi } from "vitest"
import ObservableStore from "@/main/observable"

type State = {
    count: number
    label: string
}

/**
 * Creates a store starting from a zero count and an empty label.
 * @returns The store.
 */
function createStore() {
    return new ObservableStore<State>({
        count: 0,
        label: "",
    })
}

describe("observable", () => {
    describe("ObservableStore", () => {
        test("It should start from a copy of the initial state", () => {
            const initialState: State = {
                count: 0,
                label: "",
            }
            const store = new ObservableStore(initialState)
            initialState.count = 5

            expect(store.get()).toEqual({
                count: 0,
                label: "",
            })
        })

        test("It should merge a patch and notify the listeners with the next and previous states", () => {
            const store = createStore()
            const listener = vi.fn()
            store.subscribe(listener)

            store.set({ count: 1 })

            expect(store.get()).toEqual({
                count: 1,
                label: "",
            })
            expect(listener).toHaveBeenCalledExactlyOnceWith(
                {
                    count: 1,
                    label: "",
                },
                {
                    count: 0,
                    label: "",
                },
            )
        })

        test("It should replace the state instead of mutating it", () => {
            const store = createStore()
            const before = store.get()

            store.set({ count: 1 })

            expect(before.count).toBe(0)
            expect(store.get()).not.toBe(before)
        })

        test("It should neither notify nor replace the state when nothing changed", () => {
            const store = createStore()
            const listener = vi.fn()
            store.subscribe(listener)
            const before = store.get()

            store.set({
                count: 0,
                label: "",
            })
            store.set({})

            expect(listener).not.toHaveBeenCalled()
            expect(store.get()).toBe(before)
        })

        test("It should notify every listener on emit even though nothing changed", () => {
            const store = createStore()
            const listener = vi.fn()
            store.subscribe(listener)

            store.emit()

            expect(listener).toHaveBeenCalledExactlyOnceWith(store.get(), store.get())
        })

        test("It should stop notifying a listener once unsubscribed", () => {
            const store = createStore()
            const listener = vi.fn()
            const unsubscribe = store.subscribe(listener)

            unsubscribe()
            store.set({ count: 1 })

            expect(listener).not.toHaveBeenCalled()
        })

        test("It should skip a listener unsubscribed by an earlier one during the same notification", () => {
            const store = createStore()
            const second = vi.fn()

            let unsubscribeSecond: (() => void) | null = null
            store.subscribe(() => unsubscribeSecond?.())
            unsubscribeSecond = store.subscribe(second)

            store.set({ count: 1 })

            expect(second).not.toHaveBeenCalled()
        })

        test("It should not notify a listener subscribed during the notification", () => {
            const store = createStore()
            const late = vi.fn()

            const unsubscribe = store.subscribe(() => {
                store.subscribe(late)
                unsubscribe()
            })
            store.set({ count: 1 })

            expect(late).not.toHaveBeenCalled()

            store.set({ count: 2 })
            expect(late).toHaveBeenCalledExactlyOnceWith(
                {
                    count: 2,
                    label: "",
                },
                {
                    count: 1,
                    label: "",
                },
            )
        })

        test("It should ignore subscribing an already subscribed listener again", () => {
            const store = createStore()
            const listener = vi.fn()

            store.subscribe(listener)
            store.set({ count: 1 })
            store.subscribe(listener)
            store.set({ count: 2 })

            expect(listener.mock.calls.map(([next, previous]) => [next.count, previous.count])).toEqual([
                [1, 0],
                [2, 1],
            ])
        })

        test("It should keep notifying the other listeners when one throws, then rethrow its error", () => {
            const store = createStore()
            const after = vi.fn()

            store.subscribe(() => {
                throw new Error("listener failed")
            })
            store.subscribe(after)

            expect(() => store.set({ count: 1 })).toThrow("listener failed")
            expect(after).toHaveBeenCalledOnce()
            expect(store.get().count).toBe(1)
        })

        test("It should rethrow the errors of several throwing listeners as an AggregateError", () => {
            const store = createStore()
            store.subscribe(() => {
                throw new Error("first")
            })
            store.subscribe(() => {
                throw new Error("second")
            })

            let thrown: unknown
            try {
                store.set({ count: 1 })
            } catch (error) {
                thrown = error
            }

            expect(thrown).toBeInstanceOf(AggregateError)
            expect((thrown as AggregateError).errors.map(error => (error as Error).message)).toEqual([
                "first",
                "second",
            ])
        })

        test("It should notify each listener of every change once when a listener calls set", () => {
            const store = createStore()
            const first = vi.fn((next: Readonly<State>, _previous: Readonly<State>) => {
                if (next.count === 1) store.set({ count: 2 })
            })
            const second = vi.fn()
            store.subscribe(first)
            store.subscribe(second)

            store.set({ count: 1 })

            // The first listener sees both transitions in order
            expect(first.mock.calls.map(([next, previous]) => [next.count, previous.count])).toEqual([
                [1, 0],
                [2, 1],
            ])

            // The second one is only notified of the latest state, against the last state it was notified of
            expect(second.mock.calls.map(([next, previous]) => [next.count, previous.count])).toEqual([[2, 0]])
        })

        test("It should support subclasses adding domain-specific helpers", () => {
            /**
             * A store with a helper derived from its state.
             */
            class CounterStore extends ObservableStore<State> {
                /**
                 * Increments the count by one.
                 */
                increment() {
                    this.set({ count: this.get().count + 1 })
                }
            }

            const store = new CounterStore({
                count: 0,
                label: "",
            })
            store.increment()

            expect(store.get().count).toBe(1)
        })
    })
})
