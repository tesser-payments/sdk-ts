import { TesserSigningError } from '../internal/errors.js';

export type RlpItem = {
  isList: boolean;
  payload: Buffer;
  nextOffset: number;
};

export function readTransactionFields({
  unsignedTransaction,
  prefix,
  fieldCount,
}: {
  unsignedTransaction: string;
  prefix: string;
  fieldCount: number;
}): RlpItem[] {
  if (
    typeof unsignedTransaction !== 'string' ||
    !/^0x[0-9a-fA-F]+$/.test(unsignedTransaction) ||
    unsignedTransaction.length % 2 !== 0
  ) {
    throw new TesserSigningError('Expected a 0x-prefixed hex transaction');
  }
  if (!unsignedTransaction.startsWith(prefix)) {
    throw new TesserSigningError(`Expected a ${prefix} unsigned transaction`);
  }

  const bytes = Buffer.from(unsignedTransaction.slice(prefix.length), 'hex');
  const transaction = readRlpItem(bytes, 0);
  if (transaction.nextOffset !== bytes.length) {
    throw new TesserSigningError('Unsigned transaction has trailing bytes');
  }
  return readRlpList(transaction, fieldCount);
}

export function readRlpList(item: RlpItem | undefined, count?: number): RlpItem[] {
  if (!item?.isList) {
    throw new TesserSigningError('Expected an RLP list');
  }
  const items: RlpItem[] = [];
  let offset = 0;
  while (offset < item.payload.length && (count === undefined || items.length < count)) {
    const field = readRlpItem(item.payload, offset);
    items.push(field);
    offset = field.nextOffset;
  }
  if (count !== undefined && (items.length !== count || offset !== item.payload.length)) {
    throw new TesserSigningError(`Expected exactly ${count} RLP entries`);
  }
  return items;
}

export function readRlpBytes(item: RlpItem | undefined): Buffer {
  if (!item || item.isList) {
    throw new TesserSigningError('Expected an RLP byte string');
  }
  return item.payload;
}

export function readRlpInteger(item: RlpItem | undefined): bigint {
  const bytes = readRlpBytes(item);
  if (bytes.length === 0) {
    return 0n;
  }
  if (bytes[0] === 0 || bytes.length > 32) {
    throw new TesserSigningError('Invalid unsigned integer in transaction');
  }
  return BigInt(`0x${bytes.toString('hex')}`);
}

function readRlpItem(bytes: Buffer, offset: number): RlpItem {
  const prefix = bytes[offset];
  if (prefix === undefined) {
    throw new TesserSigningError('Unsigned transaction ends unexpectedly');
  }
  if (prefix < 0x80) {
    return { isList: false, payload: bytes.subarray(offset, offset + 1), nextOffset: offset + 1 };
  }

  const isList = prefix >= 0xc0;
  let length = prefix - 0x80;
  if (isList) {
    length = prefix - 0xc0;
  }
  let start = offset + 1;
  if (length > 55) {
    const lengthSize = length - 55;
    length = readLongLength({ bytes, start, lengthSize });
    start += lengthSize;
  }

  const nextOffset = start + length;
  if (nextOffset > bytes.length) {
    throw new TesserSigningError('Unsigned transaction has a truncated RLP item');
  }
  const payload = bytes.subarray(start, nextOffset);
  if (!isList && length === 1 && payload[0] !== undefined && payload[0] < 0x80) {
    throw new TesserSigningError('Non-canonical RLP byte string');
  }
  return { isList, payload, nextOffset };
}

function readLongLength({
  bytes,
  start,
  lengthSize,
}: {
  bytes: Buffer;
  start: number;
  lengthSize: number;
}): number {
  if (start + lengthSize > bytes.length || bytes[start] === 0) {
    throw new TesserSigningError('Invalid RLP length');
  }
  const length = Number(BigInt(`0x${bytes.subarray(start, start + lengthSize).toString('hex')}`));
  if (length < 56 || length > bytes.length) {
    throw new TesserSigningError('Invalid RLP payload size');
  }
  return length;
}
