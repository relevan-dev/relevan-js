// The add-to-cart and purchase actions of the collector. UBI has no cart or
// price fields, so the order, quantity, and price go under
// `event_attributes.relevan`.

import type { UbiActionName, UbiEvent } from "./collector-internals.js";
import type { ObjectEvent } from "./collector.js";

/** A price needs its currency, as the events route checks it. */
type Price = { value?: undefined; currency?: string } | { value: number; currency: string };

/** An add-to-cart of one product. */
export type CartEvent = ObjectEvent &
  Price & {
    /** The number of items, a positive integer. */
    quantity?: number;
  };

/** One line of a purchase. Its `currency` defaults to the currency of the order. */
export interface PurchaseLine extends ObjectEvent {
  /** The number of items, a positive integer. */
  quantity?: number;
  /** The price of the line, at least 0. The collector drops it when no currency is known. */
  value?: number;
  /** The ISO 4217 code of `value`, such as `EUR`. */
  currency?: string;
}

/** A purchase of one or more products. */
export interface PurchaseEvent {
  /** The id of the order. Every line carries it, and the server report of the same order dedupes on it. */
  orderId: string;
  /** The ISO 4217 code of the line prices, such as `EUR`. */
  currency?: string;
  /** The products of the order. */
  items: PurchaseLine[];
}

/** Builds the UBI event of an action on one object, with its attribution. */
export type BuildObjectEvent = (actionName: UbiActionName, event: ObjectEvent) => UbiEvent;

interface OrderFields {
  order_id?: string;
  quantity?: number;
  value?: number;
  currency?: string;
}

function withOrderFields(event: UbiEvent, fields: OrderFields): UbiEvent {
  const defined = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  );
  return {
    ...event,
    event_attributes: {
      ...event.event_attributes,
      relevan: { ...event.event_attributes.relevan, ...defined },
    },
  };
}

/** The UBI event of an add-to-cart. */
export function addToCartEvent(build: BuildObjectEvent, cart: CartEvent): UbiEvent {
  return withOrderFields(build("add_to_cart", cart), {
    quantity: cart.quantity,
    value: cart.value,
    currency: cart.currency,
  });
}

/** One UBI event per line of the order, each with the `order_id`. */
export function purchaseEvents(build: BuildObjectEvent, order: PurchaseEvent): UbiEvent[] {
  return order.items.map((line) => {
    const currency = line.currency ?? order.currency;
    return withOrderFields(build("purchase", line), {
      order_id: order.orderId,
      quantity: line.quantity,
      value: currency === undefined ? undefined : line.value,
      currency: line.value === undefined || currency === undefined ? undefined : currency,
    });
  });
}
