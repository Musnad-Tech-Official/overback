// Explicitly gated: never enable a customer purchase before fulfillment and payment acceptance.
export const checkoutTestEnabled=process.env.EXPO_PUBLIC_CHECKOUT_TEST_ENABLED==='true';

// Native payment tests require a separate explicit flag after physical-device validation.
export const nativeTransferTestEnabled=process.env.EXPO_PUBLIC_NATIVE_TRANSFER_TEST_ENABLED==='true';

export const liveCouponEnabled = process.env.EXPO_PUBLIC_OVERBACK_LIVE_COUPONS_ENABLED === 'true';
