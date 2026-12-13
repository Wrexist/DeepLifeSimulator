/**
 * The words a finished purchase is reported with (swarm 3 OSM-16 / U4-1).
 *
 * The product's name comes from `utils/iapConfig.ts`, the one place store
 * names live, so the receipt and the row the player tapped cannot disagree.
 * Plain copy: what arrived, no "Purchase successful!".
 */
import { getProductConfig, getSubscriptionConfig } from '@/utils/iapConfig';

/** "{name} added." for a product or subscription id. */
export function purchaseAddedMessage(productId: string): string {
  const name = getProductConfig(productId)?.name ?? getSubscriptionConfig(productId)?.name;
  return name ? `${name} added.` : 'Purchase added.';
}

/**
 * A purchase the player backed out of. Quiet, never an alert (OSM-8): the
 * `cancelled` flag, or the message for paths that predate it.
 */
export function isPurchaseCancel(result: { cancelled?: boolean; message?: string } | null | undefined): boolean {
  if (!result) return false;
  if (result.cancelled) return true;
  return typeof result.message === 'string' && result.message.toLowerCase().includes('cancelled');
}
