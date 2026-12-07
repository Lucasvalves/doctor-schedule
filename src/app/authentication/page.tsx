import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { auth } from "@/lib/auth";

import LoginForm from "./components/login-form";
import SignUpForm from "./components/sign-up-form";

const AuthenticationPage = async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user) redirect("/dashboard");

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Painel esquerdo decorativo */}
      <div className="hidden lg:flex lg:w-5/12 flex-col justify-between bg-slate-900 px-12 py-10">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white text-xs font-bold">
            DS
          </div>
          <span className="text-white font-semibold text-sm">Dr. Agenda</span>
        </div>

        <div className="space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-violet-600/20 px-3 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400"></span>
            <span className="text-violet-300 text-xs font-medium">Sistema de gestão médica</span>
          </div>
          <blockquote className="text-slate-200 text-xl font-light leading-relaxed">
            "Organize sua clínica, gerencie médicos e acompanhe agendamentos em um só lugar."
          </blockquote>
          <p className="text-slate-500 text-sm">Feito para clínicas que valorizam eficiência.</p>
        </div>

        <p className="text-slate-600 text-xs">© 2025 Dr. Agenda</p>
      </div>

      {/* Painel direito — formulário */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm space-y-6">
          {/* Logo mobile */}
          <div className="flex items-center gap-2 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white text-xs font-bold">
              DS
            </div>
            <span className="font-semibold text-slate-900 text-sm">Dr. Agenda</span>
          </div>

          <div className="space-y-1">
            <h1 className="text-xl font-semibold text-slate-900">Acesse sua conta</h1>
            <p className="text-sm text-slate-500">Entre ou crie uma conta para continuar.</p>
          </div>

          <Tabs defaultValue="login" className="w-full">
            <TabsList className="grid w-full grid-cols-2 bg-slate-100">
              <TabsTrigger value="login">Entrar</TabsTrigger>
              <TabsTrigger value="register">Criar conta</TabsTrigger>
            </TabsList>
            <TabsContent value="login">
              <LoginForm />
            </TabsContent>
            <TabsContent value="register">
              <SignUpForm />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};

export default AuthenticationPage;
