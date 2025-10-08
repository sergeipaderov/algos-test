const ascii85 = {
  encode: (buf) => {
    if (!(buf instanceof Uint8Array)) {
      throw new Error("Input must be a Uint8Array");
    }

    let result = "";
    const len = buf.length;

    for (let i = 0; i < len; i += 4) {
      const chunk =
        (((buf[i] || 0) << 24) |
          ((buf[i + 1] || 0) << 16) |
          ((buf[i + 2] || 0) << 8) |
          (buf[i + 3] || 0)) >>>
        0;

      if (chunk === 0 && i + 3 < len) {
        result += "z";
        continue;
      }

      let block = "";
      let tempChunk = chunk;
      for (let j = 0; j < 5; j++) {
        block = String.fromCharCode((tempChunk % 85) + 33) + block;
        tempChunk = Math.floor(tempChunk / 85);
      }

      const bytesInChunk = len - i;
      if (bytesInChunk < 4) {
        result += block.slice(0, bytesInChunk + 1);
        break;
      }
      result += block;
    }
    return result;
  },

  decode: (str) => {
    const cleanStr = str.replace(/\s/g, "").replace(/z/g, "!!!!!");
    const len = cleanStr.length;
    const buf = [];

    for (let i = 0; i < len; i += 5) {
      let chunkStr = cleanStr.substring(i, i + 5);
      const charsInChunk = chunkStr.length;

      if (charsInChunk < 5) {
        chunkStr += "u".repeat(5 - charsInChunk);
      }

      let num = 0;
      for (let j = 0; j < 5; j++) {
        const charCode = chunkStr.charCodeAt(j);
        if (charCode < 33 || charCode > 117) {
          throw new Error("Invalid ASCII85 character found.");
        }
        num = num * 85 + (charCode - 33);
      }

      const bytes = [
        (num >>> 24) & 0xff,
        (num >>> 16) & 0xff,
        (num >>> 8) & 0xff,
        num & 0xff,
      ];

      if (charsInChunk < 5) {
        buf.push(...bytes.slice(0, charsInChunk - 1));
        break;
      }
      buf.push(...bytes);
    }
    return new Uint8Array(buf);
  },
};

function serialize(numbers) {
  if (!(numbers.length >= 5 && numbers.length <= 1000)) {
    throw new Error("Number of elements must be between 5 and 1000");
  }
  if (!numbers.every((n) => n >= 1 && n <= 300)) {
    throw new Error("Numbers must be between 1 and 300");
  }

  const count = numbers.length;
  const totalBits = 10 + count * 9;

  let bigInt = BigInt(count);
  for (const num of numbers) {
    bigInt <<= 9n;
    bigInt |= BigInt(num - 1);
  }

  const bigIntToBytes = (bi, numBytes) => {
    const bytes = [];
    let tempBigInt = bi;
    while (tempBigInt > 0n) {
      bytes.push(Number(tempBigInt & 255n));
      tempBigInt >>= 8n;
    }
    while (bytes.length < numBytes) {
      bytes.push(0);
    }
    return new Uint8Array(bytes.reverse());
  };

  const numBytes = Math.ceil(totalBits / 8);
  const byteData = bigIntToBytes(bigInt, numBytes);

  return ascii85.encode(byteData);
}

function deserialize(s) {
  const byteData = ascii85.decode(s);

  const bytesToBigInt = (bytes) => {
    let bigInt = 0n;
    for (const byte of bytes) {
      bigInt = (bigInt << 8n) + BigInt(byte);
    }
    return bigInt;
  };

  let bigInt = bytesToBigInt(byteData);
  const recoveredNumbers = [];
  const mask = (1n << 9n) - 1n;

  while (bigInt.toString(2).length > 10) {
    const numPart = bigInt & mask;
    recoveredNumbers.push(Number(numPart) + 1);
    bigInt >>= 9n;
  }

  const count = Number(bigInt);
  return recoveredNumbers.reverse().slice(0, count);
}

function runTest(name, numbers) {
  const simpleSerialization = numbers.join(",");

  try {
    const compressedSerialization = serialize(numbers);
    const deserializedNumbers = deserialize(compressedSerialization);

    const isCorrect =
      JSON.stringify(numbers) === JSON.stringify(deserializedNumbers);
    if (!isCorrect)
      throw new Error("The deserialization result does not match the original");

    const simpleLen = simpleSerialization.length;
    const compressedLen = compressedSerialization.length;
    const compressionRatio = simpleLen / compressedLen;

    console.log(`--- Test: ${name} ---`);
    console.log(`Compressed line: ${compressedSerialization}`);
    console.log(`Simple serialization length: ${simpleLen} bites`);
    console.log(`Compressed string length: ${compressedLen} bites`);
    console.log(`Compression ratio: ${compressionRatio.toFixed(2)}x\n`);
  } catch (e) {
    console.error(`--- Test: ${name} ---`);
    console.error(`Error: ${e.message}\n`);
  }
}

const randomChoices = (range, k) => {
  const arr = [];
  for (let i = 0; i < k; i++) {
    arr.push(Math.floor(Math.random() * range) + 1);
  }
  return arr;
};

console.log("--- Running tests ---");

const test1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 150, 300];
runTest("The simplest short (12 numbers)", test1);

const test2 = [
  14, 242, 228, 7, 21, 114, 213, 222, 23, 54, 166, 134, 233, 26, 163, 200, 53,
  60, 113, 296, 258, 261, 260, 135, 173, 157, 294, 271, 84, 33, 189, 206, 127,
  100, 50, 22, 234, 31, 45, 217, 14, 27, 163, 33, 193, 24, 204, 26, 104, 250,
];
runTest("Random 50 numbers", test2);

const test3 = randomChoices(300, 100);
runTest("Random 100 numbers", test3);

const test4 = randomChoices(300, 500);
runTest("Random 500 numbers", test4);

const test5 = randomChoices(300, 1000);
runTest("Random 1000 numbers", test5);

const test6 = Array.from({ length: 9 }, (_, i) => i + 1);
runTest("Boundary: all single-digit numbers (9 numbers)", test6);

const test7 = Array.from({ length: 90 }, (_, i) => i + 10);
runTest("Boundary: all two-digit numbers (90 numbers)", test7);

const test8 = Array.from({ length: 201 }, (_, i) => i + 100);
runTest("Boundary: all three-digit numbers (201 numbers)", test8);

let test9 = [];
for (let i = 1; i <= 300; i++) {
  test9.push(i, i, i);
}
runTest("Each number 3 times (900 numbers in total)", test9);
