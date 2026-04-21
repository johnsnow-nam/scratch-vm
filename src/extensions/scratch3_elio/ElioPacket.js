const STX = 0x02, ETX = 0x03, ESC = 0x23, DLE = 0x40, CRC_SEED = 0xFF;

const CMD_EXECUTE    = 0x01;
const CMD_STATUS     = 0x02;
const CMD_SENSOR_CFG = 0xF0;
const CMD_ENV        = 0xB2;
const UDP            = 0x30;

const IDX = {
    UDP: 0, CMD: 1,
    DC1: 2, DC2: 3, SV1: 4, SV2: 5,
    V3: 6, V5: 7,
    IO1: 8, IO2: 9, IO3: 10, IO4: 11,
    SONIC: 12, LINE1: 13, LINE2: 14
};

function makeOutputBuffer () {
    return new Uint8Array([UDP, CMD_EXECUTE, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
}

function _enc (ch, s) {
    if (ch <= 0x03)       { s.push(ESC); s.push((ch ^ DLE) & 0xFF); }
    else if (ch === ESC)  { s.push(ESC); s.push(ESC); }
    else                  { s.push(ch); }
}

function encodePacket (arr) {
    const s = [STX]; let crc = CRC_SEED;
    for (const ch of arr) { const b = ch & 0xFF; _enc(b, s); crc ^= b; }
    _enc(crc, s);
    s.push(ETX);
    return new Uint8Array(s);
}

class ElioParser {
    constructor (onPacket) { this._cb = onPacket; this._reset(); }
    _reset () { this._state = 0; this._buf = []; this._crc = CRC_SEED; }
    addData (data) { for (const b of data) this._byte(b & 0xFF); }
    _byte (b) {
        if (b === STX) { this._reset(); this._state = 1; return; }
        if (this._state === 0) return;
        if (this._state === 1) {
            if (b === ETX)       { this._finalize(); }
            else if (b === ESC)  { this._state = 2; }
            else if (b < ETX)    { this._reset(); }
            else                 { this._push(b); }
        } else {
            this._push(b === ESC ? ESC : (b ^ DLE));
            this._state = 1;
        }
    }
    _push (b) { this._buf.push(b); this._crc ^= b; }
    _finalize () {
        if (this._buf.length < 2) { this._reset(); return; }
        const rx = this._buf.pop();
        let c = CRC_SEED; for (const x of this._buf) c ^= x;
        if (c === rx) this._cb(new Uint8Array(this._buf));
        this._reset();
    }
}

module.exports = { encodePacket, ElioParser, makeOutputBuffer, IDX, CMD_SENSOR_CFG, CMD_ENV, CMD_STATUS, UDP };
