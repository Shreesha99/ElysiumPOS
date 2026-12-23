import { BusinessInsight, CartItem, MenuItem } from "../types";
import { auth } from "./firebase";

interface GeminiResponse<T> {
  data: T;
}

const requestGemini = async <T>(body: Record<string, unknown>): Promise<T> => {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("AUTH_REQUIRED");

  const token = await currentUser.getIdToken();
  const response = await fetch("/api/gemini", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    data?: T;
    code?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.code || "GEMINI_REQUEST_FAILED");
  }

  return (payload as GeminiResponse<T>).data;
};

export const geminiService = {
  async getUpsellSuggestions(
    cartItems: CartItem[],
    menu: MenuItem[]
  ): Promise<string[]> {
    if (cartItems.length === 0 || menu.length === 0) return [];

    try {
      const suggestions = await requestGemini<string[]>({
        action: "upsell",
        cartItems: cartItems.map((item) => ({
          name: item.name,
          quantity: item.quantity,
        })),
        menu: menu.map((item) => ({ name: item.name })),
      });

      return Array.isArray(suggestions) ? suggestions.slice(0, 3) : [];
    } catch (error) {
      console.error("Unable to load menu recommendations:", error);
      return [];
    }
  },

  async getBusinessInsights(salesData: {
    revenue: number;
    occupancy: string | number;
    staff: number;
    menuItems: number;
    pendingOrders: number;
  }): Promise<BusinessInsight[]> {
    try {
      const insights = await requestGemini<BusinessInsight[]>({
        action: "insights",
        salesData,
      });

      if (!Array.isArray(insights)) {
        throw new Error("INVALID_GEMINI_RESPONSE");
      }
      return insights;
    } catch (error) {
      if (error instanceof Error && error.message === "GEMINI_REQUEST_FAILED") {
        throw error;
      }
      throw error;
    }
  },
};
