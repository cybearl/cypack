/**
 * Matches a hexadecimal color of 3, 4, 6 or 8 digits (e.g. "#1a1a1a", "#1a1a1a80").
 */
const HEX_COLOR_REGEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

/**
 * Matches an `rgb()` or `rgba()` color, capturing its components, in either the comma or the space syntax.
 */
const RGB_COLOR_REGEX = /^rgba?\(([^)]*)\)$/i

/**
 * Matches a CSS number or percentage (e.g. "128", "-1.5", "50%").
 */
const COLOR_COMPONENT_REGEX = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?%?$/i

/**
 * Reads a component of an `rgb()` color, a percentage being scaled to `max`.
 * @param component The component (e.g. "128" or "50%").
 * @param max The value of 100% (255 for a channel, 1 for the opacity).
 * @returns The value, `NaN` when it isn't a number.
 */
function readColorComponent(component: string, max: number): number {
    if (!COLOR_COMPONENT_REGEX.test(component)) return Number.NaN

    const value = Number.parseFloat(component)
    return component.endsWith("%") ? (value / 100) * max : value
}

/**
 * Converts a CSS color to its 6-digit hexadecimal form, any opacity being dropped.
 * Reads `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()` and `rgba()` (comma or space syntax, numbers or percentages).
 * @param color The color (e.g. "rgb(26, 26, 26)" as computed by the browser, or "#1a1a1a").
 * @returns The lowercase hexadecimal color (e.g. "#1a1a1a"), `undefined` when it's fully transparent or unreadable.
 */
export function toHexColor(color: string | null | undefined): string | undefined {
    const trimmedColor = color?.trim() ?? ""

    if (HEX_COLOR_REGEX.test(trimmedColor)) {
        const digits = trimmedColor.slice(1).toLowerCase()
        const fullDigits = digits.length <= 4 ? [...digits].map(digit => digit + digit).join("") : digits
        if (fullDigits.length === 8 && fullDigits.endsWith("00")) return undefined

        return `#${fullDigits.slice(0, 6)}`
    }

    const components = trimmedColor
        .match(RGB_COLOR_REGEX)?.[1]
        .split(/[\s,/]+/)
        .filter(Boolean)

    if (!components || components.length < 3 || components.length > 4) return undefined

    const alpha = components.length === 4 ? readColorComponent(components[3], 1) : 1
    const channels = components.slice(0, 3).map(component => readColorComponent(component, 255))
    if (Number.isNaN(alpha) || alpha <= 0 || channels.some(Number.isNaN)) return undefined

    // Out-of-range channels are clamped, as browsers do
    const hexChannels = channels.map(channel =>
        Math.round(Math.min(Math.max(channel, 0), 255))
            .toString(16)
            .padStart(2, "0"),
    )

    return `#${hexChannels.join("")}`
}

/**
 * Converts a color to an `rgba()` one with the given opacity, replacing any opacity it had. A color `toHexColor`
 * can't read (e.g. "var(--primary)") is mixed with transparency through `color-mix()` instead.
 * @param color The color (e.g. "#1a1a1a", "rgb(26 26 26)" or "var(--primary)").
 * @param alpha The opacity, from 0 to 1 (clamped).
 * @returns The translucent color (e.g. "rgba(26, 26, 26, 0.4)" or "color-mix(in srgb, var(--primary) 40%, transparent)").
 */
export function toRgbaColor(color: string, alpha: number): string {
    const clampedAlpha = Math.min(Math.max(alpha, 0), 1)

    const hexColor = toHexColor(color)
    if (!hexColor) return `color-mix(in srgb, ${color} ${Number((clampedAlpha * 100).toFixed(2))}%, transparent)`

    const channels = [1, 3, 5].map(index => Number.parseInt(hexColor.slice(index, index + 2), 16))
    return `rgba(${channels.join(", ")}, ${Number(clampedAlpha.toFixed(4))})`
}

/**
 * Gets the relative luminance of a color as WCAG 2 defines it, from 0 for black to 1 for white.
 * @param color Any color `toHexColor` can read (e.g. "#1a1a1a"), its opacity being ignored.
 * @returns The luminance, `NaN` when the color is unreadable or fully transparent.
 */
export function getLuminance(color: string): number {
    const hexColor = toHexColor(color)
    if (!hexColor) return Number.NaN

    const [red, green, blue] = [1, 3, 5].map(index => {
        const channel = Number.parseInt(hexColor.slice(index, index + 2), 16) / 255
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/**
 * Gets the WCAG 2 contrast ratio between two colors, from 1 for the same color to 21 for black on white
 * (AA asks for at least 4.5 for body text and 3 for large text).
 * @param first The first color, any color `toHexColor` can read.
 * @param second The second color, in any order.
 * @returns The ratio, `NaN` when either color is unreadable (any comparison with it then being false).
 */
export function getContrastRatio(first: string, second: string): number {
    const firstLuminance = getLuminance(first)
    const secondLuminance = getLuminance(second)

    return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05)
}

/**
 * Reads a color for the hex color helpers: anything `toHexColor` reads, plus a 6-digit hex without its "#",
 * which these helpers have always accepted.
 * @param color The color.
 * @returns The lowercase 6-digit hexadecimal color, `undefined` when it's fully transparent or unreadable.
 */
function readHexColor(color: string): string | undefined {
    return toHexColor(/^[0-9a-f]{6}$/i.test(color) ? `#${color}` : color)
}

/**
 * Returns the inverse of a color (e.g. "#aabbcc" -> "#554433"), any opacity being dropped.
 * @param hexColor The color, any color `toHexColor` can read, or a 6-digit hex without its "#".
 * @returns The inverted 6-digit hexadecimal color, or the original when it's unreadable or fully transparent.
 */
export function invertHexColor(hexColor: string): string {
    const readColor = readHexColor(hexColor)
    if (!readColor) return hexColor

    const r = (255 - Number.parseInt(readColor.slice(1, 3), 16)).toString(16).padStart(2, "0")
    const g = (255 - Number.parseInt(readColor.slice(3, 5), 16)).toString(16).padStart(2, "0")
    const b = (255 - Number.parseInt(readColor.slice(5, 7), 16)).toString(16).padStart(2, "0")

    return `#${r}${g}${b}`
}

/**
 * Applies an opacity to a color, returning an 8-digit hex color, replacing any opacity it had.
 * @param hexColor The color, any color `toHexColor` can read, or a 6-digit hex without its "#".
 * @param opacity The opacity (0–1) to apply.
 * @returns The 8-digit hex color with the opacity applied, or the original when it's unreadable or fully transparent.
 */
export function applyHexColorOpacity(hexColor: string, opacity: number): string {
    const clampedOpacity = Math.min(Math.max(opacity, 0), 1)

    // A 6-digit hex keeps its digits as written (their case included)
    const readColor = /^#?[0-9a-f]{6}$/i.test(hexColor) ? `#${hexColor.replace(/^#/, "")}` : toHexColor(hexColor)
    if (!readColor) return hexColor

    const alpha = Math.round(clampedOpacity * 255)
        .toString(16)
        .padStart(2, "0")

    return `${readColor}${alpha}`
}

/**
 * Shades a color by a percentage, lightening it when positive and darkening it when negative,
 * each channel being clamped between 0 and 255, any opacity being dropped.
 * @param color The color to shade, any color `toHexColor` can read, or a 6-digit hex without its "#".
 * @param percent The percentage to shade by (e.g. 10 or -10).
 * @returns The shaded 6-digit hexadecimal color, or the original when it's unreadable or fully transparent.
 */
export function shadeColor(color: string, percent: number) {
    const readColor = readHexColor(color)
    if (!readColor) return color

    const channels = [1, 3, 5].map(index => {
        const channel = Number.parseInt(readColor.slice(index, index + 2), 16)
        const shadedChannel = Math.min(Math.max(Math.round((channel * (100 + percent)) / 100), 0), 255)

        return shadedChannel.toString(16).padStart(2, "0")
    })

    return `#${channels.join("")}`
}
