import { describe, test } from "vitest"
import {
    applyHexColorOpacity,
    getContrastRatio,
    getLuminance,
    invertHexColor,
    shadeColor,
    toHexColor,
    toRgbaColor,
} from "@/main/styling"

describe("styling", () => {
    describe("shadeColor", () => {
        test("It should lighten a color by a positive percentage", ({ expect }) => {
            expect(shadeColor("#808080", 10)).toBe("#8d8d8d")
        })

        test("It should darken a color by a negative percentage", ({ expect }) => {
            expect(shadeColor("#808080", -10)).toBe("#737373")
        })

        test("It should return the same color if the percentage is zero", ({ expect }) => {
            expect(shadeColor("#808080", 0)).toBe("#808080")
        })

        test("It should clamp channels at 255 when lightening beyond the maximum", ({ expect }) => {
            expect(shadeColor("#ff0000", 50)).toBe("#ff0000")
        })

        test("It should return a valid 7-character hex color string", ({ expect }) => {
            const result = shadeColor("#aabbcc", 20)
            expect(result).toMatch(/^#[0-9a-f]{6}$/)
        })

        test("It should clamp channels at 0 when darkening beyond the minimum", ({ expect }) => {
            expect(shadeColor("#808080", -150)).toBe("#000000")
        })

        test("It should shade short hex and rgb() colors like their 6-digit hex form", ({ expect }) => {
            expect(shadeColor("#888", 10)).toBe(shadeColor("#888888", 10))
            expect(shadeColor("rgb(128, 128, 128)", 10)).toBe("#8d8d8d")
        })

        test("It should drop the opacity of an 8-digit hex color, as it always has", ({ expect }) => {
            expect(shadeColor("#80808080", 10)).toBe("#8d8d8d")
        })

        test("It should return unreadable or fully transparent colors unchanged", ({ expect }) => {
            expect(shadeColor("var(--primary)", 10)).toBe("var(--primary)")
            expect(shadeColor("#80808000", 10)).toBe("#80808000")
        })
    })

    describe("invertHexColor", () => {
        test("It should invert a 6-digit hex color, with or without its hash", ({ expect }) => {
            expect(invertHexColor("#aabbcc")).toBe("#554433")
            expect(invertHexColor("AABBCC")).toBe("#554433")
        })

        test("It should invert short hex and rgb() colors", ({ expect }) => {
            expect(invertHexColor("#abc")).toBe("#554433")
            expect(invertHexColor("rgb(170 187 204)")).toBe("#554433")
            expect(invertHexColor("rgba(170, 187, 204, 0.5)")).toBe("#554433")
        })

        test("It should return unreadable or fully transparent colors unchanged", ({ expect }) => {
            expect(invertHexColor("red")).toBe("red")
            expect(invertHexColor("#gggggg")).toBe("#gggggg")
            expect(invertHexColor("rgba(0, 0, 0, 0)")).toBe("rgba(0, 0, 0, 0)")
        })
    })

    describe("applyHexColorOpacity", () => {
        test("It should append the opacity to a 6-digit hex color, keeping its digits as written", ({ expect }) => {
            expect(applyHexColorOpacity("#aabbcc", 0.5)).toBe("#aabbcc80")
            expect(applyHexColorOpacity("#AABBCC", 1)).toBe("#AABBCCff")
            expect(applyHexColorOpacity("aabbcc", 0)).toBe("#aabbcc00")
        })

        test("It should clamp the opacity between 0 and 1", ({ expect }) => {
            expect(applyHexColorOpacity("#aabbcc", 2)).toBe("#aabbccff")
            expect(applyHexColorOpacity("#aabbcc", -1)).toBe("#aabbcc00")
        })

        test("It should accept short hex and rgb() colors, replacing any opacity they had", ({ expect }) => {
            expect(applyHexColorOpacity("#abc", 0.2)).toBe("#aabbcc33")
            expect(applyHexColorOpacity("rgba(170, 187, 204, 0.9)", 0.2)).toBe("#aabbcc33")
            expect(applyHexColorOpacity("#aabbccff", 0.2)).toBe("#aabbcc33")
        })

        test("It should return unreadable colors unchanged", ({ expect }) => {
            expect(applyHexColorOpacity("transparent", 0.5)).toBe("transparent")
        })
    })

    describe("toHexColor", () => {
        test("It should lowercase a 6-digit hex color", ({ expect }) => {
            expect(toHexColor("#1A1A1A")).toBe("#1a1a1a")
        })

        test("It should expand a 3-digit hex color", ({ expect }) => {
            expect(toHexColor("#AbC")).toBe("#aabbcc")
        })

        test("It should drop the opacity of 4-digit and 8-digit hex colors", ({ expect }) => {
            expect(toHexColor("#abc8")).toBe("#aabbcc")
            expect(toHexColor("#aabbcc80")).toBe("#aabbcc")
        })

        test("It should read rgb() and rgba() colors in the comma and space syntaxes", ({ expect }) => {
            expect(toHexColor("rgb(26, 26, 26)")).toBe("#1a1a1a")
            expect(toHexColor("rgba(26, 26, 26, 0.5)")).toBe("#1a1a1a")
            expect(toHexColor("rgb(26 26 26 / 50%)")).toBe("#1a1a1a")
            expect(toHexColor("RGB( 255 , 0 , 0 )")).toBe("#ff0000")
        })

        test("It should read percentages and clamp out-of-range channels", ({ expect }) => {
            expect(toHexColor("rgb(100%, 50%, 0%)")).toBe("#ff8000")
            expect(toHexColor("rgb(300, -20, 12.6)")).toBe("#ff000d")
        })

        test("It should trim the surrounding whitespace", ({ expect }) => {
            expect(toHexColor("  #abc  ")).toBe("#aabbcc")
        })

        test("It should return undefined for fully transparent colors", ({ expect }) => {
            expect(toHexColor("rgba(0, 0, 0, 0)")).toBeUndefined()
            expect(toHexColor("rgb(0 0 0 / 0%)")).toBeUndefined()
            expect(toHexColor("#00000000")).toBeUndefined()
            expect(toHexColor("#0000")).toBeUndefined()
        })

        test("It should return undefined for unreadable colors", ({ expect }) => {
            expect(toHexColor(undefined)).toBeUndefined()
            expect(toHexColor(null)).toBeUndefined()
            expect(toHexColor("")).toBeUndefined()
            expect(toHexColor("red")).toBeUndefined()
            expect(toHexColor("var(--primary)")).toBeUndefined()
            expect(toHexColor("#abcde")).toBeUndefined()
            expect(toHexColor("rgb(1, 2)")).toBeUndefined()
            expect(toHexColor("rgb(1, 2, 3, 4, 5)")).toBeUndefined()
            expect(toHexColor("rgb(a, b, c)")).toBeUndefined()
            expect(toHexColor("rgb(12abc, 0, 0)")).toBeUndefined()
        })
    })

    describe("toRgbaColor", () => {
        test("It should convert a readable color to rgba() with the given opacity", ({ expect }) => {
            expect(toRgbaColor("#1a1a1a", 0.4)).toBe("rgba(26, 26, 26, 0.4)")
            expect(toRgbaColor("#abc", 1)).toBe("rgba(170, 187, 204, 1)")
            expect(toRgbaColor("#aabbcc80", 0.25)).toBe("rgba(170, 187, 204, 0.25)")
            expect(toRgbaColor("rgb(26 26 26 / 0.9)", 0.4)).toBe("rgba(26, 26, 26, 0.4)")
        })

        test("It should clamp the opacity and round it to 4 decimals", ({ expect }) => {
            expect(toRgbaColor("#000", 1.5)).toBe("rgba(0, 0, 0, 1)")
            expect(toRgbaColor("#000", 0.1 + 0.2)).toBe("rgba(0, 0, 0, 0.3)")
        })

        test("It should fall back to color-mix() for colors it can't read", ({ expect }) => {
            expect(toRgbaColor("var(--primary)", 0.4)).toBe("color-mix(in srgb, var(--primary) 40%, transparent)")
            expect(toRgbaColor("red", 0.125)).toBe("color-mix(in srgb, red 12.5%, transparent)")
        })
    })

    describe("getLuminance", () => {
        test("It should return 0 for black and 1 for white", ({ expect }) => {
            expect(getLuminance("#000000")).toBe(0)
            expect(getLuminance("#fff")).toBe(1)
        })

        test("It should follow the WCAG formula", ({ expect }) => {
            expect(getLuminance("#808080")).toBeCloseTo(0.2158605, 6)
            expect(getLuminance("rgb(255, 0, 0)")).toBeCloseTo(0.2126, 6)
        })

        test("It should return NaN for unreadable colors", ({ expect }) => {
            expect(getLuminance("var(--primary)")).toBeNaN()
        })
    })

    describe("getContrastRatio", () => {
        test("It should return 21 for black on white, in either order", ({ expect }) => {
            expect(getContrastRatio("#000", "#fff")).toBe(21)
            expect(getContrastRatio("#fff", "#000")).toBe(21)
        })

        test("It should return 1 for the same color", ({ expect }) => {
            expect(getContrastRatio("#1a1a1a", "rgb(26, 26, 26)")).toBe(1)
        })

        test("It should match a known WCAG ratio", ({ expect }) => {
            expect(getContrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2)
        })

        test("It should return NaN, failing any threshold, when a color is unreadable", ({ expect }) => {
            const ratio = getContrastRatio("#000", "transparent")

            expect(ratio).toBeNaN()
            expect(ratio >= 4.5).toBe(false)
        })
    })
})
