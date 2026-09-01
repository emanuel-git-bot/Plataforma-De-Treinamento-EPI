// ─── Login Page ───────────────────────────────────────────────────────────────

import { useState } from "react";
import { Settings, Mail, Lock, ArrowRight, Loader2 } from "lucide-react";
import { cn } from "../lib/utils";
import { BrandMark, BrandWordmark } from "../components/ui/BrandMark";
import { apiFetch } from "../lib/api";
import type { View, AppUser } from "../types";

export function LoginPage({
  onNavigate,
  onLogin,
  notice,
}: {
  onNavigate: (v: View) => void;
  onLogin: (u: AppUser) => void;
  notice?: string | null;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    
    setLoading(true);
    setError("");

    try {
      const data = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      localStorage.setItem("jwt_token", data.token);
      onLogin(data.user as AppUser);
      onNavigate(data.user.role === "admin" ? "admin" : data.user.role === "company" ? "b2b" : "my-panel");
    } catch (err: any) {
      setError(err.message || "Credenciais inválidas");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 relative items-end">
        <img
          src="https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=900&h=1200&fit=crop&auto=format"
          alt="Segurança do trabalho"
          className="absolute inset-0 w-full h-full object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#120E0A]/80 to-[#120E0A]/20" />
        <div className="relative z-10 p-12 pb-16">
          <div className="flex items-center gap-2 mb-8">
            <BrandMark size="lg" />
            <BrandWordmark className="text-2xl text-foreground" />
          </div>
          <h2 className="font-['Barlow_Condensed'] text-5xl font-black text-foreground leading-tight mb-4">
            Treinamentos EPI<br />
            <span className="text-orange-400">certificados digitais.</span>
          </h2>
          <p className="text-slate-400 leading-relaxed">
            Plataforma moderna para cursos obrigatórios de segurança do trabalho.
          </p>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <BrandMark size="md" />
            <BrandWordmark className="text-xl text-foreground" />
          </div>

          <h1 className="font-['Barlow_Condensed'] text-4xl font-bold text-foreground mb-1">
            Entrar
          </h1>
          <p className="text-muted-foreground text-sm mb-8">Bem-vindo de volta</p>

          {/* Google button (temporarily disabled) */}
          {/*
          <button
            className="w-full flex items-center justify-center gap-3 py-3 bg-white hover:bg-gray-50 text-gray-800 font-medium text-sm rounded-md transition-colors mb-4 border border-gray-200"
          >
            ...
          </button>
          
          <div className="flex items-center gap-3 mb-4">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground">ou</span>
            <div className="flex-1 h-px bg-border" />
          </div>
          */}

          {notice && (
            <p className="p-3 mb-4 bg-orange-500/10 border border-orange-500/20 text-orange-300 text-sm rounded-md">
              {notice}
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 mb-6">
            <div>
              <label className="text-xs font-mono text-muted-foreground block mb-1.5">E-MAIL</label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                placeholder="seu@email.com"
                className="w-full bg-muted border border-border rounded-md px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-orange-500/50"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-mono text-muted-foreground">SENHA</label>
                <button type="button" className="text-xs text-orange-400 hover:text-orange-300 transition-colors">
                  Esqueci a senha
                </button>
              </div>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                placeholder="••••••••"
                className="w-full bg-muted border border-border rounded-md px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-orange-500/50"
              />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 mt-4 bg-orange-500 hover:bg-orange-400 disabled:opacity-60 text-[#120E0A] font-semibold rounded-md transition-colors flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="animate-spin" size={16} /> : "Entrar na plataforma"}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>


          <p className="text-center text-sm text-muted-foreground">
            Não tem conta?{" "}
            <button
              onClick={() => onNavigate("register")}
              className="text-orange-400 hover:text-orange-300 transition-colors font-medium mr-2"
            >
              Cadastrar-se
            </button>
            |
            <button
              onClick={() => onNavigate("b2b-register")}
              className="text-orange-400 hover:text-orange-300 transition-colors font-medium ml-2"
            >
              Para Empresas
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
