import { BrowserWindow } from "electron"

/**
 * Anything that can be subscribed to, such as an `ObservableStore`, whose listener receives each new value
 * (any further argument, like the previous value, is ignored).
 */
export type Subscribable<T> = {
    /**
     * Subscribes a listener to the changes.
     * @param listener The function called with each new value.
     * @returns A function that removes the subscription.
     */
    subscribe(listener: (value: T) => void): () => void
}

/**
 * Sends a message to the renderer of every open window, skipping the windows (or their contents)
 * already destroyed.
 * @param channel The channel to send the message on.
 * @param payload The value to send, which must be serializable by the structured clone algorithm.
 */
export function broadcastToAllWindows(channel: string, payload: unknown) {
    for (const window of BrowserWindow.getAllWindows()) {
        if (window.isDestroyed() || window.webContents.isDestroyed()) continue
        window.webContents.send(channel, payload)
    }
}

/**
 * Broadcasts each new value of a store to every open window, the current value isn't sent,
 * only the changes that follow.
 * @param store The store to follow.
 * @param channel The channel to broadcast the values on.
 * @returns A function that stops the broadcast.
 */
export function bindStoreToChannel<T>(store: Subscribable<T>, channel: string): () => void {
    return store.subscribe(value => broadcastToAllWindows(channel, value))
}
