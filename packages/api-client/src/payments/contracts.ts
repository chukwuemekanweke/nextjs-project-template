/**
 * Wire contracts owned by the payments domain. Every `amount` is an actual
 * currency amount (NGN 1,500.50 is `1500.50`), never minor units.
 */
export type GetWalletTransactionsQueryParams = {
  Cursor?: string;
  Limit?: number | string;
};

export type WalletTransactionResponse = {
  amount: number | string;
  currencyCode: string;
  timestamp: string;
  transactionCategory: string;
  transactionTitle: string;
  transactionType: string;
};

export type GetWalletTransactionsQueryResponse = {
  nextCursor: string | null;
  transactions: Array<WalletTransactionResponse>;
};

export type GetWalletTopUpTransactionPathParams = {
  walletTransactionId: string;
};
export type GetWalletTopUpTransactionQueryResponse = {
  amount: number | string;
  currencyCode: string;
  description: string | null;
  merchantReference: string;
  paymentMethodType: string;
  paymentProviderName: string;
  timestamp: string;
  transactionTitle: string;
  walletTransactionId: string;
  /**
   * `null` until the receipt has been issued (asynchronously, after the
   * top-up succeeds). A top-up never has an invoice.
   */
  receiptId: string | null;
  receiptNumber: string | null;
};

export type SetPaymentProviderActivationPathParams = { id: string };
export type SetPaymentProviderActivationMutationRequest = { isActive: boolean };
export type SetPaymentProviderActivationMutationResponse = void;

export type InitiatePaymentMutationRequest = {
  /**
   * Actual currency amount, sent as an exact JSON number (see
   * `moneyAmountToJsonNumber` in `@template/forms`). The backend rejects,
   * never rounds, more decimal places than the currency allows.
   */
  amount: number;
  currencyId: string;
  paymentIntent: string;
  paymentProviderId: string;
};

export type InitiatePaymentMutationResponse = {
  expiresAtUtc: string | null;
  merchantReference: string;
  paymentInstruction: Record<string, string>;
  paymentMethodType: string;
  paymentProviderId: string;
  paymentProviderName: string;
  paymentStatus: string;
};

export const paymentsOperations = {
  getWalletTopUpTransaction: {
    method: "GET",
    path: "/api/v1/payments/wallet-transactions/top-ups/{walletTransactionId}",
  },
  getWalletTransactions: {
    method: "GET",
    path: "/api/v1/payments/wallet-transactions",
  },
  initiatePayment: { method: "POST", path: "/api/v1/payments/initiate" },
  setPaymentProviderActivation: {
    method: "PUT",
    path: "/api/v1/payment-providers/{id}/activation",
  },
} as const;
