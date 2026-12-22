import { LEGAL_CHECKOUT_NOTE, legalHref } from './legal.js';

const [beforeAgb, afterAgb] = LEGAL_CHECKOUT_NOTE.split('AGB');
const [betweenLinks, afterWiderruf] = afterAgb.split('Widerrufsbelehrung');

/**
 * Checkout note with stable links to AGB and Widerruf. Used in the payment
 * area now and ready for the later checkout. The rendered text is exactly
 * LEGAL_CHECKOUT_NOTE.
 */
export default function CheckoutLegalNotice({ className = '' }) {
  return (
    <p className={`checkout-legal${className ? ` ${className}` : ''}`}>
      {beforeAgb}
      <a href={legalHref('agb')}>AGB</a>
      {betweenLinks}
      <a href={legalHref('widerruf')}>Widerrufsbelehrung</a>
      {afterWiderruf}
    </p>
  );
}
