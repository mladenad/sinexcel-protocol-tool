import { 
    CanFrame, 
    DecodedFrame, 
    PROTOCOL_CODE_DEFAULT, 
    REGISTERS,
    RegisterType,
    MSG_TYPE_SET,
    MSG_TYPE_QUERY,
    ERROR_CODES
} from '../types';

export class CanProtocolService {
    
    /**
     * Constructs the 29-bit Extended Frame ID for Sinexcel
     * ID = [Protocol 7b] [Dest 11b] [Src 11b]
     */
    static buildFrameId(dstGroup: number, dstSub: number, srcGroup: number = 0, srcSub: number = 0): number {
        // Address Construction (11 bits): [Group 5b] [Sub 6b]
        const dstAddr = ((dstGroup & 0x1F) << 6) | (dstSub & 0x3F);
        const srcAddr = ((srcGroup & 0x1F) << 6) | (srcSub & 0x3F);
        const protocol = PROTOCOL_CODE_DEFAULT & 0x7F;

        let id = 0;
        id |= (protocol << 22); // Shift to bits 22-28
        id |= (dstAddr << 11);  // Shift to bits 11-21
        id |= srcAddr;          // Bits 0-10
        
        return id >>> 0;
    }

    /**
     * Parses a 29-bit ID into Protocol, Dest, Source
     */
    static parseFrameId(id: number) {
        const protocolCode = (id >> 22) & 0x7F;
        const dstAddrFull = (id >> 11) & 0x7FF;
        const srcAddrFull = id & 0x7FF;

        return {
            protocolCode,
            dstGroup: (dstAddrFull >> 6) & 0x1F,
            dstSub: dstAddrFull & 0x3F,
            srcGroup: (srcAddrFull >> 6) & 0x1F,
            srcSub: srcAddrFull & 0x3F,
        };
    }

    /**
     * Generates the 8-byte data payload
     */
    static buildDataPayload(msgId: number, value: number, regType: RegisterType): Uint8Array {
        const buffer = new ArrayBuffer(8);
        const view = new DataView(buffer);

        // Byte 0: Message Type
        // If 0x0202 (Query), use 0x50, else 0x03 (Set)
        const msgType = (msgId === 0x0202) ? MSG_TYPE_QUERY : MSG_TYPE_SET;
        view.setUint8(0, msgType);

        // Byte 1: Error Type (Always F0 for commands)
        view.setUint8(1, 0xF0);

        // Byte 2-3: Message ID (Register)
        view.setUint16(2, msgId, false); // Big Endian

        // Byte 4-7: Data
        let payloadVal = 0;

        if (msgId === 0x0202) {
            // Query command data is fixed to 0
            payloadVal = 0;
        } else {
            // Scaling logic for Set Commands
            if (regType === RegisterType.WRITE_ONLY_FLOAT_X10) {
                payloadVal = Math.round(value * 10);
            } else if (regType === RegisterType.WRITE_ONLY_FLOAT_CURR) {
                // Formula: (Input * 1024) / 20
                payloadVal = Math.round((value * 1024) / 20);
            } else {
                payloadVal = Math.floor(value);
            }
        }
        
        view.setInt32(4, payloadVal, false); // Big Endian

        return new Uint8Array(buffer);
    }

    /**
     * Decodes an 8-byte payload
     */
    static decodeFrame(id: number, dataBytes: Uint8Array): DecodedFrame {
        const view = new DataView(dataBytes.buffer);
        const idParts = this.parseFrameId(id);

        const msgType = view.getUint8(0);
        const error = view.getUint8(1);
        const msgId = view.getUint16(2, false);
        const rawValue = view.getInt32(4, false);

        let decodedValue: string | number = rawValue;
        let isError = false;
        let errorDescription = ERROR_CODES[error] || "Unknown Error";

        if (error !== 0xF0) {
            isError = true;
        } else {
            // Success, attempt to scale/format value
            const regDef = REGISTERS[msgId];
            if (regDef) {
                if (regDef.scaleRead) {
                    decodedValue = (rawValue * regDef.scaleRead).toFixed(2);
                } else if (msgId === 0x0202) {
                    // Split Int32 into two Int16s? Spec says Byte4-5 and Byte6-7
                    // Actually spec says 0x0202 reply is:
                    // Byte 4-5: DC Status (Int16)
                    // Byte 6-7: AC Status (Int16)
                    const dcStatus = (rawValue >> 16) & 0xFFFF;
                    const acStatus = rawValue & 0xFFFF;
                    decodedValue = `DC:0x${dcStatus.toString(16)} AC:0x${acStatus.toString(16)}`;
                } else if (msgId === 0x020A) {
                    // Versions
                    const acVer = (rawValue >> 16) & 0xFFFF;
                    const dcVer = rawValue & 0xFFFF;
                    decodedValue = `AC:v${acVer} DC:v${dcVer}`;
                }
            }
        }

        return {
            ...idParts,
            msgType,
            error,
            msgId,
            rawPayloadHex: Array.from(dataBytes).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' '),
            decodedValue,
            isError,
            errorDescription: isError ? errorDescription : undefined
        };
    }
}