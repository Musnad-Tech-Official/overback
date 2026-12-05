// Explicitly gated: never enable a customer purchase before fulfillment and payment acceptance.
export const checkoutTestEnabled=process.env.EXPO_PUBLIC_CHECKOUT_TEST_ENABLED==='true';
