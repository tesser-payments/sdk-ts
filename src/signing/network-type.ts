import { TesserConfigError } from '../internal/errors.js';

const SIGNING_NETWORKS = {
  BASE: { format: 'eip1559', chainId: 8453n },
  BASE_SEPOLIA: { format: 'eip1559', chainId: 84532n },
  ETHEREUM: { format: 'eip1559', chainId: 1n },
  ETHEREUM_SEPOLIA: { format: 'eip1559', chainId: 11155111n },
  POLYGON: { format: 'eip1559', chainId: 137n },
  POLYGON_AMOY: { format: 'eip1559', chainId: 80002n },
  SOLANA: { format: 'solana' },
  TEMPO: { format: 'tempo', chainId: 4217n },
  TEMPO_MODERATO: { format: 'tempo', chainId: 42431n },
} as const;

export type SupportedNetwork = keyof typeof SIGNING_NETWORKS;
type SigningNetwork = (typeof SIGNING_NETWORKS)[SupportedNetwork];
export type SponsoredNetwork = Exclude<SigningNetwork, { format: 'solana' }>;

export function resolveSigningNetwork(network: SupportedNetwork): SigningNetwork {
  if (!Object.hasOwn(SIGNING_NETWORKS, network)) {
    const supported = Object.keys(SIGNING_NETWORKS).sort().join(', ');
    throw new TesserConfigError(`Unsupported network: '${network}'. Supported: ${supported}`);
  }
  return SIGNING_NETWORKS[network];
}
