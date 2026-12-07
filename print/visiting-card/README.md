# CUITA Tech Solutions: Visiting Card

| File | Use |
|---|---|
| `cuita-visiting-card.pdf` | **Send this to the printer.** 2 pages: page 1 is the front, page 2 is the back. |
| `front.png`, `back.png` | Previews at 300 dpi (for WhatsApp, email, or checking) |
| `proof-front.png`, `proof-back.png` | The same previews with a red **cut line** and a blue dashed **safe line** |

## Tell the print shop
- **Size:** 89 × 51 mm (3.5 × 2 in), standard visiting card
- **Bleed:** 3 mm included. The PDF page is 95 × 57 mm, so they trim to 89 × 51 mm.
- **Printing:** both sides, full colour
- **Paper:** 350 gsm or thicker. Matte or velvet lamination is recommended (easier to scan the QR code than glossy).

## QR code
- Opens **https://www.cuitatech.com**
- Error correction M, standard quiet zone, 20.5 mm code size
- The build script checks it automatically by reading the QR code back from `back.png`
- Before printing in bulk, print one copy at **100% scale** (no "fit to page") and scan it with a phone

## Change the card
Company details come from `src/data/site.ts` (phone, email, address, website, Udyam number). After editing that file, rebuild the card:
```bash
node print/visiting-card/make-card.cjs
```
This needs Google Chrome installed (it's used to produce the PDF and the previews).
