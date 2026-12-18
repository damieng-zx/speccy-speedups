; VU-3D Turbo — speed patches for Psion's VU-3D (1982), ZX Spectrum 48K.
;
; Assembles against the original 'c' code block (31501..63683) and appends new
; routines in the free RAM just above it (F8C4..), below the UDGs at FF58.
; Every patch reproduces the original's output exactly (same pixels, same
; values left in memory); see README.md and tools/verify.ts.
;
;   sjasmplus --nologo src/turbo.asm

        DEVICE ZXSPECTRUM48

ORIG_START  equ 31501           ; 7B0D
ORIG_LEN    equ 32183
ORIG_END    equ ORIG_START+ORIG_LEN    ; F8C4

        org ORIG_START
        incbin "../orig/sideA/blk07.bin"

; ---------------------------------------------------------------------------
; Original routines and variables we hook into
; ---------------------------------------------------------------------------
DIV32       equ 0xE251          ; IX:IY / BC:DE (32 by 32 bit restoring divide)
MAG         equ 0xB02C          ; magnification (16-bit)
DEPTH       equ 0xB029          ; z + 0x60 of the point being projected
LINE_CUR    equ 0xCE8C          ; line drawer: current point (L=x, H=y)
LINE_FAR    equ 0xCE8E          ; line drawer: the end with the larger x
LINE_ORIG   equ 0xCE93          ; original line drawer after its first instruction
PLOTVEC     equ 0xDDD2          ; plot-mode vector: DC8C OR, DC92 erase, DC99 XOR, DC9F test
SCRADDR     equ 0xDDAC          ; B=y C=x -> HL=screen byte, A=pixel mask
PTS_ZHI     equ 0x8751          ; high byte of z in point 0 (6-byte points from 874C)
PTS_LAST    equ 0x874A          ; byte offset of the last point
POLY_N      equ 0x9884          ; polygon count (word)
POLY_END    equ 0xB6B9          ; end of the working polygon list
CLIP_SRC    equ 0xB6BB          ; clip pass source pointer (left at end of copy)

; ---------------------------------------------------------------------------
; Hook 1: projection. B571..B5C9 multiplies each coordinate by MAG with the
; 16x16 signed multiply at E202 and divides by DEPTH with the 32/32 divide at
; E251 (~13,500 T-states a coordinate). Replace the body with one call.
; ---------------------------------------------------------------------------
        org 0xB57A
        call proj               ; BC = coord in, BC = screen value out
        jp 0xB5CA               ; store BC at (IX+0/1) and carry on

; ---------------------------------------------------------------------------
; Hook 2: the line drawer CE90 (HL = one end, BC = the other) recomputes the
; screen address for every pixel through two calls (~700 T a pixel). Replace
; it for the three standard plot modes; anything else runs the original.
; ---------------------------------------------------------------------------
        org 0xCE90
        jp line_fast

; ---------------------------------------------------------------------------
; Hook 3: each of the four clip passes copies and rebuilds the whole polygon
; list even when no point is outside the clip plane.
; ---------------------------------------------------------------------------
        org 0xB6ED
        jp clipfast
B6ED_BODY   equ 0xB6F0          ; original code after the 3 bytes we replaced

; ---------------------------------------------------------------------------
; Hook 4: rotation. B5FF..B613 calls B44B for every point, which does nine
; 8x16 multiplies (DF69) through memory-held loop variables.
; ---------------------------------------------------------------------------
        org 0xB5FF
        jp xform

; ---------------------------------------------------------------------------
; Hook 5: the clip stage BA5D runs four plane passes, shuffling every point's
; coordinates before and after each. When every point is already inside all
; four planes (-80 <= x <= 79, -127 <= y <= 128, the same 16-bit tests the
; passes make) the stage changes nothing but its work copy and a few loop
; variables, so do just that.
; ---------------------------------------------------------------------------
        org 0xBA5D
        jp clipall              ; replaces CALL B9CA
BA5D_NEXT   equ 0xBA60

        org 0xB580              ; dead since hook 1: B57A jumps over it to B5CA
clipall:
        ld hl,(POLY_N)
        ld a,h
        or a
        jr nz,.orig
        or l
        jr z,.orig
        ld hl,0x874C
        ld bc,(PTS_LAST)
.l:     ld a,(hl)
        add a,0x50
        ld e,a
        inc hl
        ld a,(hl)
        adc a,0
        jr nz,.orig
        ld a,e
        cp 0xA0
        jr nc,.orig             ; x outside -80..79
        inc hl
        ld a,(hl)
        add a,0x7F
        inc hl
        ld a,(hl)
        adc a,0
        jr nz,.orig             ; y outside -127..128
        ld a,b
        or c
        jr z,.ok
        inc hl                  ; HL was at y high byte: step to next x
        inc hl
        inc hl
        ld a,c
        sub 6
        ld c,a
        jr nc,.l
        dec b
        jp p,.l
.orig:  call 0xB9CA
        jp BA5D_NEXT
.ok:    jp clipall_ok
        ASSERT $ <= 0xB5CA



; ---------------------------------------------------------------------------
; Hook 6: BAAF compacts the point array after clipping. For every deleted
; point it LDIRs the whole rest of the array down 6 bytes (quadratic). Do it
; in one pass with identical results: kept points packed in order, every
; freed slot left holding a copy of the last record (as the repeated shifts
; leave it), the same index map at F760 and the same remap of the polygons.
; ---------------------------------------------------------------------------
PT_BASE     equ 0x874C
IDXMAP      equ 0xF760
REMAP       equ 0xBB12          ; original: renumber polygon vertices via IDXMAP

        org 0xBAAF
compact:
        ld hl,(POLY_N)
        ld a,h
        or l
        ret z
        ld hl,(PTS_LAST)
        ld de,PT_BASE+6
        add hl,de               ; HL = end of the array
        ld (cp_end),hl
        ld a,l
        ld (.cl+1),a
        ld a,h
        ld (.ch+1),a
        exx
        ld bc,0                 ; next new index
        ld hl,IDXMAP
        exx
        ld hl,PTS_ZHI           ; HL = z high byte of the record being read
        ld de,PT_BASE           ; DE = write slot
.lp:    bit 7,(hl)
        jr nz,.del
        exx
        ld (hl),c
        inc hl
        ld (hl),b
        inc hl
        inc bc
        exx
        ld bc,-5
        add hl,bc
        ldi
        ldi
        ldi
        ldi
        ldi
        ldi
        jr .nx
.del:   exx
        xor a
        ld (hl),a
        inc hl
        ld (hl),a
        inc hl
        exx
        inc hl
.nx:    ld a,l                  ; HL = start of the next record
.cl:    cp 0
        jr nz,.go
        ld a,h
.ch:    cp 0
        jp z,compact_end
.go:    ld bc,5
        add hl,bc
        jr .lp
        ASSERT $ <= REMAP

        org 0xB70E
        jp polycopy

; B602-B613 is the tail of the old rotation loop, dead since hook 4.
; identmap: F760 = 0,1,2,... for DE points (HL = 0 on entry).
        org 0xB602
identmap:
        ld b,d
        ld c,e
        ld d,h
        ld e,l
        ld hl,IDXMAP
.m:     ld (hl),e
        inc hl
        ld (hl),d
        inc hl
        inc de
        dec bc
        ld a,b
        or c
        jr nz,.m
        ret
        ASSERT $ <= 0xB614

; Hook 7: the index-by-repeated-subtraction loop in the clip intersection
        org 0xB893
        call div6
        jr 0xB89C
        ASSERT $ <= 0xB89C


; ---------------------------------------------------------------------------
; Hook 9: E202, the general signed 16x16 -> 32 multiply used all through the
; hidden-line and shade code (HL:DE = BC * DE). The original shifts a memory
; word with RR (IX+d) 16 times. Same results, including its quirk (when DE is
; negative it negates both operands), the E200 word it leaves (FFFE when the
; multiplicand is negative, else 0), IX = E200, A = B = C = 0 and its flags.
; ---------------------------------------------------------------------------
        org 0xE202
mul16:  bit 7,d
        jr z,.pos
        xor a
        sub e
        ld e,a
        sbc a,a
        sub d
        ld d,a                  ; DE = -DE
        xor a
        sub c
        ld c,a
        sbc a,a
        sub b
        ld b,a                  ; BC = -BC
.pos:                           ; = the original's E218 entry (no sign quirk)
mul16_u:
        push de                 ; DE = multiplier (unsigned), BC = multiplicand
        ld hl,0
        ld a,d
        or a
        ld a,16
        jr nz,.l
        ld d,e                  ; multiplier below 256 (nearly every call):
        ld e,h                  ; 8 steps on its low byte give the same product
        ld a,8
.l:     add hl,hl
        rl e
        rl d
        jr nc,.n
        add hl,bc
        jr nc,.n
        inc de
.n:     dec a
        jr nz,.l                ; DE:HL = multiplier * multiplicand, unsigned
        ex de,hl                ; HL = high word, DE = low word
        ld a,b
        rla
        sbc a,a                 ; A = FF if the multiplicand is negative; carry kept
        pop bc
        jr nc,.p
        sbc hl,bc               ; signed: high -= multiplier (carry is set: +1 below)
        inc hl
.p:     ld (0xE201),a
        or a
        rla                     ; A = FE or 0, carry = sign (the original's last RL B)
        ld (0xE200),a
        ld ix,0xE200
        ld a,1
        dec a                   ; A = 0: Z and N set, H, S, P/V clear
        ld b,a
        ld c,a
        push bc                 ; the original leaves 0 in the slot below SP
        pop bc
        ret
        ASSERT $ <= 0xE251

; D9CB and D9DD call the original's E218 (multiply without the sign quirk),
; which is now inside the new routine: point them at its equivalent entry.
        org 0xD9CB+1
        dw mul16_u
        org 0xD9DD+1
        dw mul16_u

; Hook 11: DF5C, the matrix builder's 8x8 multiply (A * E, result in L and A),
; called only from DE73, which then uses only A and L. Its worker DF69 is the
; same arithmetic as mul8, so call that and reuse DF69's 73 bytes.
        org 0xDF5C
df5c_mul:
        ld d,0
        bit 7,e
        jr z,.p
        dec d
.p:     ld b,a
        ld hl,0
        call mul8
        ld a,l
        ret
div_setup:
        exx
        push hl
        push bc
        ld hl,0                 ; HL' = remainder high
        exx
        push bc
        exx
        pop bc                  ; BC' = divisor high
        exx
        jp div_go

; Tail of the one-pass compaction (hook 6). DE = first free slot W.
; The repeated shifts of the original leave every slot from W to the old
; last one holding a copy of the old last record: replicate it the same way.
compact_end:
        ld (0xB6BD),de
        ld hl,(cp_end)
        ld bc,-6
        add hl,bc               ; HL = old last record
        or a
        sbc hl,de               ; bytes to fill (-6 when nothing was deleted)
        ret c                   ; nothing deleted: the map is the identity and
                                ; BB12's renumbering would rewrite the same values
        jr z,.nofill
        ld b,h
        ld c,l
        ld hl,(cp_end)
        dec hl                  ; source: last byte of the old last record
        ld d,h
        ld e,l
        ld a,e
        sub 6
        ld e,a
        jr nc,.d
        dec d
.d:     lddr
.nofill:
        ld hl,(0xB6BD)
        ld de,-0x8752
        add hl,de
        ld (PTS_LAST),hl
        ex de,hl                ; DE = new last offset, as the original leaves it
        ld hl,PTS_LAST+1
        ld bc,0
        jp REMAP
cp_end: dw 0
        ASSERT $ <= 0xDFB2

; Hook 10: E251, the 32/32 restoring divide (IX:IY / BC:DE -> IX:IY quotient,
; BC:DE remainder, HL = divisor low). The original keeps the 32-bit remainder
; half on the stack (EX (SP),HL every step); here the high halves live in the
; alternate set (saved and restored). Same algorithm step for step, including
; keeping a step whose high-word subtraction borrows but gives zero.
        org 0xE251
div32:  ld a,b
        or c
        or d
        or e
        scf
        ret z                   ; divide by zero: as the original
        jp div_setup
div_go: ld hl,0                 ; HL = remainder low
        ld b,32
.l:     add ix,ix               ; dividend high, carry = its top bit
        adc hl,hl
        exx
        adc hl,hl
        exx
        add iy,iy
        jr nc,.a
        inc ix                  ; IY's top bit into IX
.a:     or a
        sbc hl,de
        exx
        sbc hl,bc
        exx
        inc iy
        jr nc,.n
        jr z,.n
        add hl,de
        exx
        adc hl,bc
        exx
        dec iy
.n:     djnz .l
        jp div_exit
        ASSERT $ <= 0xE288

; ---------------------------------------------------------------------------
; B44B (the old per-point rotation) is only called from the loop xform
; replaces, so its 108 bytes are free for code.
; ---------------------------------------------------------------------------
        org 0xB44B
; ---------------------------------------------------------------------------
; clipfast: B6ED clips the polygon list against z >= 0. When no point has
; z < 0 (and the count fits the original's 8-bit counter) the rebuild leaves
; everything as it was apart from the EF60 work copy and CLIP_SRC, so do just
; that. Otherwise run the original.
; ---------------------------------------------------------------------------
clipfast:
        ld hl,(POLY_N)
        ld a,h
        or a
        jr nz,.orig
        or l
        jr z,.orig
        ld hl,PTS_ZHI
        ld bc,(PTS_LAST)
        ld de,6
.chk:   bit 7,(hl)
        jr nz,.orig
        ld a,b
        or c
        jr z,.ok
        add hl,de
        ld a,c
        sub e
        ld c,a
        jr nc,.chk
        dec b
        jr .chk
.ok:    ; same copy as B6ED: (POLY_N .. POLY_END) -> EF60
        jp clipcopy
.orig:  ld hl,(0xB6B9)          ; the 3 bytes we overwrote
        jp B6ED_BODY

clipcopy:
        ld hl,(POLY_END)
        ld bc,POLY_N
        or a
        sbc hl,bc
        ld b,h
        ld c,l
        ld hl,POLY_N
        ld de,0xEF60
        ldir
        ld (CLIP_SRC),de        ; where the pass leaves its source pointer
        jp passtail

clipall_ok:
        call clipcopy           ; EF60 work copy and CLIP_SRC, as each pass leaves them
        ld hl,0x004F
        ld (0xB6C9),hl          ; last plane constant
        ld hl,0xFFFA
        ld (0xB6CB),hl          ; point loop counter after its borrow
        ld hl,-2
        add hl,sp
        ld (0xB6CD),hl          ; SP the last coordinate swap saved
        ret


; Exit of the fast 32/32 divide (hook 10), in the last bytes of this area.
div_exit:
        ex de,hl                ; DE = remainder low, HL = divisor low
        exx
        pop bc                  ; restore BC'
        ex (sp),hl              ; restore HL', leave the remainder high
        exx                     ; in the slot the original leaves it in
        pop bc                  ; BC = remainder high
        xor a                   ; A = 0, flags as the original's OR A
        ret
        ASSERT $ <= 0xB4B7

; ===========================================================================
        org ORIG_END
; ===========================================================================

; ---------------------------------------------------------------------------
; proj: BC = signed coordinate. Returns BC = round(coord*MAG / DEPTH) exactly
; as the original computes it (including its sign quirks), IY = the unsigned
; quotient (as the original leaves it). Preserves IX.
; ---------------------------------------------------------------------------
proj:
        ld de,(MAG)
        bit 7,d                 ; E202 negates both operands when DE < 0
        jr z,.dpos
        xor a
        sub e
        ld e,a
        sbc a,a
        sub d
        ld d,a
        xor a
        sub c
        ld c,a
        sbc a,a
        sub b
        ld b,a
.dpos:
        xor a
        bit 7,b                 ; sign of the product = sign of (negated) BC
        jr z,.bpos
        sub c
        ld c,a
        sbc a,a
        sub b
        ld b,a
        ld a,0xFF
.bpos:
        ld (.sign),a
        ld (0xE201),a           ; E202 leaves FFFE here for a negative
        and 0xFE                ; multiplicand, else 0
        ld (0xE200),a
        ; --- unsigned BC * DE -> DE:HL --------------------------------------
        ld hl,0
        ld a,16
.ml:    add hl,hl
        rl e
        rl d
        jr nc,.mn
        add hl,bc
        jr nc,.mn
        inc de
.mn:    dec a
        jr nz,.ml
        ; DE:HL = product. Add DEPTH/2 (rounding).
        ld bc,(DEPTH)
        push bc
        srl b
        rr c
        add hl,bc
        jr nc,.nc
        inc de
.nc:    pop bc                  ; BC = divisor
        ld a,b
        or c
        jr z,.div0              ; E251 returns at once: quotient = dividend low
        ex de,hl                ; HL = high word, DE = low word
        or a
        sbc hl,bc
        add hl,bc
        jr nc,.slow             ; quotient needs more than 16 bits
        ; --- 32/16 -> 16 restoring divide, remainder in HL ------------------
        ld a,16
.dl:    sla e
        rl d
        adc hl,hl
        jr c,.dov
        sbc hl,bc
        jr nc,.d1
        add hl,bc
        dec a
        jr nz,.dl
        jr .ddone
.dov:   or a
        sbc hl,bc
.d1:    inc e
        dec a
        jr nz,.dl
.ddone: ex de,hl                ; HL = quotient
        jr .result
.div0:  jr .result              ; HL = dividend low already
.slow:  ; rare: let the original divide produce the (truncated) 32-bit quotient
        push ix
        push hl
        pop ix                  ; IX = dividend high
        push de
        pop iy                  ; IY = dividend low
        ld d,b
        ld e,c                  ; DE = divisor
        ld bc,0
        call DIV32
        push iy
        pop hl
        pop ix
.result:
        push hl
        pop iy                  ; original leaves the quotient in IY
        ld a,(.sign)
        or a
        jr z,.pos
        xor a
        sub l
        ld l,a
        sbc a,a
        sub h
        ld h,a
.pos:   ld b,h
        ld c,l
        ret
.sign:  db 0

        include "line.inc"

; ---------------------------------------------------------------------------
; xform: rotate every point by the 3x3 matrix at AFF8 (coefficients are
; signed 1/128ths), exactly as B44B/DF69 do. Entry as at B5FF: HL = (B043) =
; offset of the last point. Exit to B614 with memory and registers as the
; original loop leaves them.
; ---------------------------------------------------------------------------
MATRIX      equ 0xAFF8
PT_SRC      equ 0x802E          ; figure points (x,y,z words)
PT_OFF      equ 0xB043          ; loop offset
XF_TMP      equ 0xB001          ; B44B's 6-byte result buffer

xform:
        ld a,(MATRIX+0)
        ld (xm0),a
        ld a,(MATRIX+1)
        ld (xm1),a
        ld a,(MATRIX+2)
        ld (xm2),a
        ld a,(MATRIX+3)
        ld (xm3),a
        ld a,(MATRIX+4)
        ld (xm4),a
        ld a,(MATRIX+5)
        ld (xm5),a
        ld a,(MATRIX+6)
        ld (xm6),a
        ld a,(MATRIX+7)
        ld (xm7),a
        ld a,(MATRIX+8)
        ld (xm8),a
        ld bc,PT_SRC
        add hl,bc
        push hl
        pop ix                  ; IX = source point
        ld bc,0x874C-PT_SRC
        add hl,bc
        push hl
        pop iy                  ; IY = destination point
xf_pt:
        ld hl,0
        ld e,(ix+0)
        ld d,(ix+1)
        ld b,0
xm0     equ $-1
        call mul8
        ld e,(ix+2)
        ld d,(ix+3)
        ld b,0
xm1     equ $-1
        call mul8
        ld e,(ix+4)
        ld d,(ix+5)
        ld b,0
xm2     equ $-1
        call mul8
        ld (iy+0),l
        ld (iy+1),h
        ld hl,0
        ld e,(ix+0)
        ld d,(ix+1)
        ld b,0
xm3     equ $-1
        call mul8
        ld e,(ix+2)
        ld d,(ix+3)
        ld b,0
xm4     equ $-1
        call mul8
        ld e,(ix+4)
        ld d,(ix+5)
        ld b,0
xm5     equ $-1
        call mul8
        ld (iy+2),l
        ld (iy+3),h
        ld hl,0
        ld e,(ix+0)
        ld d,(ix+1)
        ld b,0
xm6     equ $-1
        call mul8
        ld e,(ix+2)
        ld d,(ix+3)
        ld b,0
xm7     equ $-1
        call mul8
        ld e,(ix+4)
        ld d,(ix+5)
        ld b,0
xm8     equ $-1
        call mul8
        ld (iy+4),l
        ld (iy+5),h
        ; next point, with the original's loop test
        ld hl,(PT_OFF)
        ld bc,6
        or a
        sbc hl,bc
        jr c,xf_done
        ld (PT_OFF),hl
        ld bc,-6
        add ix,bc
        add iy,bc
        jp xf_pt
xf_done:  ; leave things as the last B44B call and the loop exit would
        push iy
        pop hl
        ld de,XF_TMP
        ld bc,6
        ldir                    ; B001..B006 = last result; DE = B007
        ld (0xB021),de          ; B44B's output pointer ends at B007
        ld (0xB01D),ix          ; its source pointer
        ld hl,MATRIX+9
        ld (0xB01F),hl          ; its matrix pointer
        ld a,1                  ; B44B's row/column counters stop at 1
        ld (0xB023),a
        ld (0xB024),a
        xor a
        ld l,(iy+4)
        ld h,(iy+5)
        push hl
        ld bc,6
        add ix,bc               ; IX = source + 6
        push iy
        pop hl
        add hl,bc
        ex de,hl                ; DE = destination + 6
        pop iy                  ; IY = last row sum
        ld hl,(PT_OFF)
        or a
        sbc hl,bc               ; HL, BC and flags as the loop exit leaves them
        ld (PT_OFF),hl
        jp 0xB614


TURBO_END:
        ASSERT TURBO_END <= ROWLO

; ---------------------------------------------------------------------------
; Screen row address tables for the line drawer (page aligned), with the
; pixel masks tucked into the unused tail of the low-byte page.
; ---------------------------------------------------------------------------
        org ROWLO
y = 0
        DUP 192
        db ((y & 0x38) << 2) & 0xFF
y = y + 1
        EDUP
        db 0x80,0x40,0x20,0x10,0x08,0x04,0x02,0x01
        db 0x7F,0xBF,0xDF,0xEF,0xF7,0xFB,0xFD,0xFE

; Hook 7 helper. B893 turned the array offset in HL into a point index by
; subtracting 6 one step at a time (about 126 steps per new clip point).
; Same results by long division: DE = HL/6, HL = 0, BC = 6, A kept.
; HL is always a multiple of 6 below 6*512 (the array ends at 904A).
div6:   push af
        ld de,0
        ld bc,6*512
        ld a,9
.l:     srl b
        rr c
        sla e
        rl d
        or a
        sbc hl,bc
        jr nc,.k
        add hl,bc
        jr .n
.k:     inc e
.n:     dec a
        jr nz,.l
        pop af
        ret
passtail2:
        ld a,0xFF
        ld (0xB6BF),a
        ld (0xB6C5),hl          ; HL = 0
        jp identmap
        ASSERT $ <= ROWHI
        org ROWHI
y = 0
        DUP 192
        db 0x40 | ((y & 0xC0) >> 3) | (y & 7)
y = y + 1
        EDUP
TABLES_END:

; second code area: between the tables and the UDGs
        org TABLES_END
; mul8: HL += coef (B, signed 1/128ths) * v (DE), using DF69's exact
; arithmetic: w = 2v + floor(v/64) as 24 bits, then for each of the low 7
; bits of |coef| add the top 16 bits of (w << i), rounded on bit 7.
mul8:
        push hl
        ld a,b
        or a
        jp p,.p
        neg
        ld b,a
        xor a
        sub e
        ld e,a
        sbc a,a
        sub d
        ld d,a
.p:     ld c,e
        ld e,d
        ld a,d
        rla
        sbc a,a
        ld d,a                  ; D:E:C = v sign-extended to 24 bits
        ld h,a
        sla c
        rl e
        rl d                    ; 2v
        ld a,c
        rla
        ld a,e
        ld l,d
        rla
        rl l
        rl h                    ; H:L:A = 4v >> 8
        add a,c
        ld c,a
        adc hl,de
        ex de,hl                ; D:E:C = w
        pop hl
        DUP 6
        srl b
        jr nc,1F
        ld a,c
        rla
        adc hl,de
1       sla c
        rl e
        rl d
        EDUP
        srl b
        ret nc
        ld a,c
        rla
        adc hl,de
        ret

; ---------------------------------------------------------------------------
; Hook 8: B70E copies the polygon list 906A -> 9886 one vertex at a time,
; clipping each polygon against the eye plane (z < 0). When no vertex is
; behind the eye nothing is clipped and the result is a plain copy, so check
; that first, then LDIR and leave every variable as the original walk would.
; FF58-FFFF is free: this program's UDGs live at 7B0D (UDG sysvar).
; ---------------------------------------------------------------------------
SRC_POLY    equ 0x906A
SRC_N       equ 0x9068
DST_POLY    equ 0x9886
B70E_NEXT   equ 0xB711
polycopy:
        ld hl,(SRC_N)
        ld a,h
        or a
        jr nz,.orig             ; 256 or more polygons
        or l
        jr z,.orig              ; none
        ld b,a
        ld hl,SRC_POLY
.poly:  ld a,(hl)
        inc hl
        or a
        jr z,.orig              ; empty polygon
        ld c,a
        ld a,(hl)
        inc hl
        or a
        jr nz,.orig             ; vertex count high byte set
.vtx:   ld e,(hl)
        inc hl
        ld d,(hl)
        inc hl
        push hl
        ex de,hl
        ld d,h
        ld e,l
        add hl,hl
        add hl,de
        add hl,hl
        ld de,PTS_ZHI
        add hl,de               ; z high byte of the vertex, as B947 finds it
        bit 7,(hl)
        ex de,hl
        pop hl
        jr nz,.orig             ; behind the eye: needs clipping
        dec c
        jr nz,.vtx
        djnz .poly
        ld (CLIP_SRC),hl        ; source end
        ld (0xB6C3),de          ; last vertex's z pointer
        ld de,SRC_POLY
        or a
        sbc hl,de
        ld b,h
        ld c,l                  ; BC = list length
        ld de,DST_POLY
        add hl,de               ; destination end
        ld de,0xA084
        push hl
        sbc hl,de               ; carry clear here (no overflow above)
        pop hl
        jr nc,.orig             ; would run out of room: let the original report it
        ld (POLY_END),hl
        push hl
        pop ix
        ld hl,SRC_POLY
        ld de,DST_POLY
        ldir
        ld iy,(CLIP_SRC)
        ld hl,(0x802C)
        ld (PTS_LAST),hl
        ld de,PT_BASE+6
        add hl,de
        ld (0xB6BD),hl
        ld a,(SRC_N)
        ld l,a
        ld h,0
        ld (POLY_N),hl
        ld l,h
        ld (0xB6C5),hl
        dec h
        ld a,h
        ld (0xB6BF),a
        jp compact
.orig:  ld hl,(0x802C)
        jp B70E_NEXT

; The rest of a clip pass that clips nothing: the original walks the copied
; list (leaving B6C3 = z pointer of the last vertex, B6BF = FF, B6C5 = 0)
; and compacts the points, rebuilding F760 as the identity map.
passtail:
        ld hl,(POLY_END)
        dec hl
        ld d,(hl)
        dec hl
        ld e,(hl)
        ex de,hl                ; last vertex index
        ld d,h
        ld e,l
        add hl,hl
        add hl,de
        add hl,hl
        ld de,PTS_ZHI
        add hl,de
        ld (0xB6C3),hl
        ld hl,(PTS_LAST)
        ld de,6
        add hl,de               ; 6 * point count
        push hl
        ld de,PT_BASE
        add hl,de
        ld (0xB6BD),hl
        pop hl
        call div6               ; DE = point count, HL = 0
        jp passtail2

HIGH_END:
        ASSERT HIGH_END <= 0x10000

        SAVEBIN "../build/vu3d_c.bin", ORIG_START, HIGH_END-ORIG_START
        DISPLAY "turbo code: ", /H, ORIG_END, " .. ", /H, TURBO_END, " (", /D, TURBO_END-ORIG_END, " bytes), tables to ", /H, TABLES_END, ", high code to ", /H, HIGH_END
