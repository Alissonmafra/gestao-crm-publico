import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { isChunkError, reloadOnceForStaleChunk } from "@/lib/lazyWithRetry";

interface State { error: Error | null }

export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ErrorBoundary]", {
      error,
      componentStack: info.componentStack,
      pathname: window.location.pathname,
    });
    if (isChunkError(error)) reloadOnceForStaleChunk();
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    const staleVersion = isChunkError(this.state.error);

    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-xl font-semibold text-foreground">Algo deu errado ao abrir esta tela</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          {staleVersion
            ? "A versão desta aba ficou desatualizada. Atualize para carregar a versão mais recente."
            : "Não foi possível carregar esta tela. Tente novamente; seus dados não serão alterados."}
        </p>
        <div className="flex gap-2">
          <Button onClick={() => window.location.reload()}>
            {staleVersion ? "Atualizar" : "Tentar novamente"}
          </Button>
          <Button variant="outline" onClick={() => (window.location.href = "/")}>Voltar ao início</Button>
        </div>
      </div>
    );
  }
}
