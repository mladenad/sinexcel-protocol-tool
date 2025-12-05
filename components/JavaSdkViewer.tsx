import React from 'react';

const JAVA_SOURCE = `package com.maxwell.charging.protocol;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.HashMap;
import java.util.Map;

/**
 * Service class for MXR100080B-DCs Charging Module CAN Protocol.
 * Based on V1.00.01 Spec.
 */
public class MxrCanProtocol {

    // --- Constants ---
    public static final int MXR_ID_DEFAULT = 0x15;
    public static final int MODULE_TYPE_FIXED = 0x81;
    public static final int MONITOR_ADDR = 0xA0;
    public static final int BROADCAST_ADDR = 0xFF;

    // --- Enums ---
    public enum ReturnCode {
        NORMAL(0xF0, "Return to normal"),
        FORCED_DEFAULT(0xF1, "Normal but forced to default"),
        FAILURE(0xF2, "Failure, discard frame"),
        COMMAND(0x00, "Command Frame");

        private final int code;
        private final String description;

        ReturnCode(int code, String description) {
            this.code = code;
            this.description = description;
        }

        public static ReturnCode fromByte(byte b) {
            int val = b & 0xFF;
            for (ReturnCode rc : values()) {
                if (rc.code == val) return rc;
            }
            return COMMAND; // Default to command if unknown 0x00
        }
    }

    public enum Register {
        OUTPUT_VOLTAGE(0x0001, true, "Output Voltage", "V"),
        OUTPUT_CURRENT(0x0002, true, "Output Current", "A"),
        INPUT_VOLTAGE(0x0004, true, "Input Voltage", "V"),
        INLET_TEMP(0x0006, true, "Inlet Temp", "C"),
        ALARM_INFO(0x0100, false, "Alarm Info", ""),
        STATUS(0x0101, false, "Status", ""),
        ON_OFF_STATUS(0x0110, false, "ON/OFF Status", ""),
        CONTROL_COMMAND(0x0400, false, "Control Command", ""), // 0=Start, 1=Stop
        SET_OUTPUT_VOLTAGE(0x0410, true, "Set Output Voltage", "V"),
        SET_OUTPUT_CURRENT(0x0411, true, "Set Output Current", "A"),
        TROUBLESHOOTING(0x0301, false, "Troubleshooting", "");

        private final int address;
        private final boolean isFloat; // If false, use Int32
        private final String name;
        private final String unit;

        Register(int address, boolean isFloat, String name, String unit) {
            this.address = address;
            this.isFloat = isFloat;
            this.name = name;
            this.unit = unit;
        }

        public int getAddress() { return address; }
        public boolean isFloat() { return isFloat; }
        public String getName() { return name; }
        public String getUnit() { return unit; }
        
        private static final Map<Integer, Register> map = new HashMap<>();
        static {
            for (Register r : values()) map.put(r.address, r);
        }
        
        public static Register fromAddress(int addr) {
            return map.get(addr);
        }
    }

    // --- Data Structures ---
    public static class CanId {
        public int mxrId;
        public int moduleType;
        public int dstAddr;
        public int srcAddr;

        public CanId(int mxrId, int moduleType, int dstAddr, int srcAddr) {
            this.mxrId = mxrId;
            this.moduleType = moduleType;
            this.dstAddr = dstAddr;
            this.srcAddr = srcAddr;
        }
        
        public int toRawId() {
            int id = 0;
            id |= (mxrId & 0x1F) << 24;
            id |= (moduleType & 0xFF) << 16;
            id |= (dstAddr & 0xFF) << 8;
            id |= (srcAddr & 0xFF);
            return id;
        }
    }

    public static class DecodedFrame {
        public CanId id;
        public Register register;
        public Number value;
        public ReturnCode returnCode;
        public boolean isError;

        @Override
        public String toString() {
            return String.format("Reg: %s | Val: %s%s | Src: 0x%02X", 
                register != null ? register.name : "Unknown",
                value,
                register != null ? register.unit : "",
                id.srcAddr);
        }
    }

    // --- Core Methods ---

    /**
     * Builds the 29-bit CAN ID.
     */
    public static int buildId(int dstAddr) {
        return new CanId(MXR_ID_DEFAULT, MODULE_TYPE_FIXED, dstAddr, MONITOR_ADDR).toRawId();
    }

    /**
     * Builds the 8-byte Data Payload for sending a command.
     */
    public static byte[] buildPayload(Register reg, Number value) {
        ByteBuffer buffer = ByteBuffer.allocate(8);
        buffer.order(ByteOrder.BIG_ENDIAN);

        buffer.put((byte) 0x00); // Reserved
        buffer.put((byte) 0x00); // Reserved
        buffer.putShort((short) reg.address);

        if (reg.isFloat) {
            buffer.putFloat(value.floatValue());
        } else {
            buffer.putInt(value.intValue());
        }

        return buffer.array();
    }

    /**
     * Decodes a received CAN Frame.
     */
    public static DecodedFrame decode(int rawId, byte[] data) {
        if (data.length != 8) throw new IllegalArgumentException("Data must be 8 bytes");

        DecodedFrame result = new DecodedFrame();
        
        // Parse ID
        result.id = new CanId(
            (rawId >> 24) & 0x1F,
            (rawId >> 16) & 0xFF,
            (rawId >> 8) & 0xFF,
            rawId & 0xFF
        );

        ByteBuffer buffer = ByteBuffer.wrap(data);
        buffer.order(ByteOrder.BIG_ENDIAN);

        // Parse Payload
        byte returnCodeByte = buffer.get();
        result.returnCode = ReturnCode.fromByte(returnCodeByte);
        
        // Byte 1 Reserved
        buffer.get(); 
        
        // Register
        int regAddr = buffer.getShort() & 0xFFFF;
        result.register = Register.fromAddress(regAddr);

        // Value
        if (result.returnCode == ReturnCode.FAILURE) {
             result.isError = true;
             result.value = 0;
        } else {
            if (result.register != null && result.register.isFloat) {
                result.value = buffer.getFloat();
            } else {
                result.value = buffer.getInt();
            }
        }

        return result;
    }
    
    // Main method for testing
    public static void main(String[] args) {
        // Example: Set Output Voltage to 700V for Module 0x01
        int id = buildId(0x01);
        byte[] payload = buildPayload(Register.SET_OUTPUT_VOLTAGE, 700.0f);
        
        System.out.printf("CMD ID: %08X Payload: ", id);
        for(byte b : payload) System.out.printf("%02X ", b);
        System.out.println();
        
        // Example: Decode Response
        // 1581A002 F0000001442F0000
        byte[] respData = new byte[]{(byte)0xF0, 0x00, 0x00, 0x01, 0x44, 0x2F, 0x00, 0x00};
        DecodedFrame decoded = decode(0x1581A002, respData);
        System.out.println("DECODED: " + decoded.toString());
    }
}
`;

export const JavaSdkViewer: React.FC = () => {
    
    const handleDownload = () => {
        const element = document.createElement("a");
        const file = new Blob([JAVA_SOURCE], {type: 'text/plain'});
        element.href = URL.createObjectURL(file);
        element.download = "MxrCanProtocol.java";
        document.body.appendChild(element);
        element.click();
        document.body.removeChild(element);
    };

    const handleCopy = () => {
        navigator.clipboard.writeText(JAVA_SOURCE);
        alert("Java code copied to clipboard!");
    };

    return (
        <div className="bg-industrial-800 rounded-xl border border-industrial-700 p-6 shadow-xl h-full flex flex-col">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-200 flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-orange-500"></div>
                    Java SDK (Generated)
                </h2>
                <div className="flex gap-2">
                    <button 
                        onClick={handleCopy}
                        className="bg-industrial-700 hover:bg-industrial-600 text-white px-3 py-1 rounded text-sm transition-colors"
                    >
                        Copy
                    </button>
                    <button 
                        onClick={handleDownload}
                        className="bg-accent hover:bg-blue-600 text-white px-3 py-1 rounded text-sm transition-colors font-medium"
                    >
                        Download .java
                    </button>
                </div>
            </div>
            
            <div className="flex-1 relative bg-industrial-900 rounded-lg border border-industrial-700 overflow-hidden">
                <div className="absolute inset-0 overflow-auto p-4">
                    <pre className="text-xs font-mono text-gray-300 leading-relaxed">
                        <code>{JAVA_SOURCE}</code>
                    </pre>
                </div>
            </div>
            
            <div className="mt-4 text-xs text-gray-500">
                <p>This class implements the full specification including Bit-packing, Big Endian conversion, and Register Enums. It depends only on standard Java libraries.</p>
            </div>
        </div>
    );
};
