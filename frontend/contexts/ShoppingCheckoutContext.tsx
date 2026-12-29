import React, { createContext, useCallback, useContext, useState } from 'react';
import { PickedImage } from '../lib/media';
import { ShoppingSplitMethod, SplitMemberDraft } from '../lib/shoppingSplit';

export interface CheckoutDraftItem {
  key: string;
  shoppingItemId?: string;
  name: string;
  quantity: number;
  unit: string;
  price: number;
  included: boolean;
  beneficiaryUserIds: string[];
}

export interface ShoppingCheckoutDraft {
  groupId: string;
  listId: string;
  listName: string;
  currency: string;
  paidByUserId: string;
  deliveryCharge: number;
  taxAmount: number;
  extraCharges: number;
  discountAmount: number;
  notes: string;
  splitMethod: ShoppingSplitMethod;
  markListCompleted: boolean;
  items: CheckoutDraftItem[];
  members: SplitMemberDraft[];
  receiptImage: PickedImage | null;
}

interface ShoppingCheckoutContextValue {
  draft: ShoppingCheckoutDraft | null;
  setDraft: React.Dispatch<React.SetStateAction<ShoppingCheckoutDraft | null>>;
  clearDraft: () => void;
}

const ShoppingCheckoutContext = createContext<
  ShoppingCheckoutContextValue | undefined
>(undefined);

export function ShoppingCheckoutProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [draft, setDraft] = useState<ShoppingCheckoutDraft | null>(null);

  const clearDraft = useCallback(() => {
    setDraft(null);
  }, []);

  return (
    <ShoppingCheckoutContext.Provider value={{ draft, setDraft, clearDraft }}>
      {children}
    </ShoppingCheckoutContext.Provider>
  );
}

export function useShoppingCheckout() {
  const ctx = useContext(ShoppingCheckoutContext);
  if (!ctx) {
    throw new Error(
      'useShoppingCheckout must be used inside ShoppingCheckoutProvider.'
    );
  }
  return ctx;
}
