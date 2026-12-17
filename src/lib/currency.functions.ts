import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const SUPPORTED = ["SAR", "AED", "KWD", "QAR", "OMR", "BHD", "USD", "EUR", "GBP"] as const;

const InputSchema = z.object({
  amountEGP: z.number().min(0).max(10_000_000),
  target: z.enum(SUPPORTED),
});

export type ConvertResult = {
  amount: number;
  target: string;
  rate: number;
  updatedAt: string;
};

export type RatesResult = {
  base: "EGP";
  rates: Record<string, number>;
  updatedAt: string;
};

export const getExchangeRates = createServerFn({ method: "GET" }).handler(
  async (): Promise<RatesResult> => {
    const res = await fetch("https://open.er-api.com/v6/latest/EGP");
    if (!res.ok) throw new Error("تعذّر جلب أسعار الصرف حالياً.");
    const json = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_utc?: string;
    };
    if (json.result !== "success" || !json.rates) {
      throw new Error("خدمة أسعار الصرف غير متاحة حالياً.");
    }
    const rates: Record<string, number> = { EGP: 1 };
    for (const c of SUPPORTED) {
      if (json.rates[c]) rates[c] = json.rates[c];
    }
    return {
      base: "EGP",
      rates,
      updatedAt: json.time_last_update_utc ?? new Date().toUTCString(),
    };
  },
);

export const convertCurrency = createServerFn({ method: "POST" })
  .validator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }): Promise<ConvertResult> => {
    const res = await fetch("https://open.er-api.com/v6/latest/EGP");
    if (!res.ok) throw new Error("تعذّر جلب أسعار الصرف حالياً.");
    const json = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_utc?: string;
    };
    if (json.result !== "success" || !json.rates) {
      throw new Error("خدمة أسعار الصرف غير متاحة حالياً.");
    }
    const rate = json.rates[data.target];
    if (!rate) throw new Error("العملة المطلوبة غير مدعومة.");
    return {
      amount: Number((data.amountEGP * rate).toFixed(2)),
      target: data.target,
      rate: Number(rate.toFixed(6)),
      updatedAt: json.time_last_update_utc ?? new Date().toUTCString(),
    };
  });
