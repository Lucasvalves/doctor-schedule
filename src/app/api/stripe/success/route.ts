import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Stripe from "stripe";

import { auth } from "@/lib/auth";
import { db } from "@/db";
import { sessionsTable, usersTable } from "@/db/schema";

export const GET = async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("session_id");

  if (!sessionId) {
    redirect("/new-subscription");
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error("Stripe secret key not found");
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: "2025-05-28.basil",
  });

  // Busca a sessão do Stripe para confirmar pagamento
  const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["subscription"],
  });

  if (checkoutSession.payment_status !== "paid") {
    redirect("/new-subscription");
  }

  // subscription_data não existe no tipo Response — o userId vem da subscription expandida
  const subscription = checkoutSession.subscription as Stripe.Subscription | null;
  const userId = subscription?.metadata?.userId;

  // Fallback: pega o userId da sessão autenticada atual
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const resolvedUserId = userId ?? session?.user?.id;

  if (!resolvedUserId) {
    redirect("/authentication");
  }

  // Atualiza plano no banco
  await db
    .update(usersTable)
    .set({
      stripeSubscriptionId: subscription?.id ?? null,
      stripeCustomerId: checkoutSession.customer as string ?? null,
      plan: "essential",
    })
    .where(eq(usersTable.id, resolvedUserId));

  // Invalida cookie cache
  await db
    .delete(sessionsTable)
    .where(eq(sessionsTable.userId, resolvedUserId));

  redirect("/dashboard");
};
