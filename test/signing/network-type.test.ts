import { expect, it } from 'vitest';
import { type SupportedNetwork, resolveSigningNetwork } from '../../src/signing/network-type.js';

it('lists supported networks alphabetically for an unknown network', () => {
  expect(() => resolveSigningNetwork('NOT_A_NETWORK' as SupportedNetwork)).toThrow(
    "Unsupported network: 'NOT_A_NETWORK'. Supported: BASE, BASE_SEPOLIA, ETHEREUM, ETHEREUM_SEPOLIA, POLYGON, POLYGON_AMOY, SOLANA, TEMPO, TEMPO_MODERATO",
  );
});
