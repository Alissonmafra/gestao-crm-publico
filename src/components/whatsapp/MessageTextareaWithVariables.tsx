import * as React from "react";
import { useState, useRef, useEffect } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { User, MapPin, Phone, Hash } from "lucide-react";

const VARIABLES = [
  { key: "nome", label: "Nome completo", description: "Nome completo do lead", icon: User },
  { key: "primeiro_nome", label: "Primeiro nome", description: "Apenas o primeiro nome", icon: User },
  { key: "cidade", label: "Cidade", description: "Cidade do lead", icon: MapPin },
  { key: "uf", label: "UF", description: "Estado do lead", icon: Hash },
  { key: "telefone", label: "Telefone", description: "Telefone do lead", icon: Phone },
];

interface MessageTextareaWithVariablesProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  id?: string;
}

export function MessageTextareaWithVariables({
  value,
  onChange,
  placeholder,
  rows = 6,
  id,
}: MessageTextareaWithVariablesProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [triggerPosition, setTriggerPosition] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0 });
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Filtrar variáveis baseado no termo de busca
  const filteredVariables = VARIABLES.filter((v) =>
    v.key.toLowerCase().includes(searchTerm.toLowerCase()) ||
    v.label.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Calcular posição do dropdown
  const updateDropdownPosition = () => {
    if (!textareaRef.current) return;
    
    const textarea = textareaRef.current;
    const rect = textarea.getBoundingClientRect();
    
    // Posicionar abaixo do textarea
    setDropdownPosition({
      top: rect.height + 4,
      left: 0,
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    const cursorPosition = e.target.selectionStart || 0;

    // Verificar se os últimos 2 caracteres antes do cursor são "{{"
    const textBeforeCursor = newValue.substring(0, cursorPosition);
    
    // Procurar pelo último "{{" não fechado
    const lastOpenBrace = textBeforeCursor.lastIndexOf("{{");
    const lastCloseBrace = textBeforeCursor.lastIndexOf("}}");

    if (lastOpenBrace > lastCloseBrace && lastOpenBrace !== -1) {
      // Temos um "{{" aberto - mostrar sugestões
      const searchText = textBeforeCursor.substring(lastOpenBrace + 2);
      
      // Só mostrar se não contiver caracteres inválidos
      if (!/[{}]/.test(searchText)) {
        setShowSuggestions(true);
        setTriggerPosition(lastOpenBrace);
        setSearchTerm(searchText);
        setSelectedIndex(0);
        updateDropdownPosition();
      }
    } else {
      setShowSuggestions(false);
      setSearchTerm("");
    }

    onChange(newValue);
  };

  const insertVariable = (variableKey: string) => {
    if (!textareaRef.current) return;

    // Montar novo texto: antes do {{ + {{variavel}} + resto
    const beforeTrigger = value.substring(0, triggerPosition);
    const cursorPosition = textareaRef.current.selectionStart || 0;
    const afterCursor = value.substring(cursorPosition);

    const newValue = `${beforeTrigger}{{${variableKey}}}${afterCursor}`;
    onChange(newValue);
    setShowSuggestions(false);
    setSearchTerm("");

    // Focar no textarea e posicionar cursor após a variável inserida
    setTimeout(() => {
      if (textareaRef.current) {
        const newCursorPos = beforeTrigger.length + variableKey.length + 4; // +4 para {{ e }}
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!showSuggestions || filteredVariables.length === 0) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) => 
          prev < filteredVariables.length - 1 ? prev + 1 : 0
        );
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => 
          prev > 0 ? prev - 1 : filteredVariables.length - 1
        );
        break;
      case "Enter":
      case "Tab":
        e.preventDefault();
        insertVariable(filteredVariables[selectedIndex].key);
        break;
      case "Escape":
        e.preventDefault();
        setShowSuggestions(false);
        setSearchTerm("");
        break;
    }
  };

  // Fechar dropdown ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        textareaRef.current &&
        !textareaRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative">
      <Textarea
        ref={textareaRef}
        id={id}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={rows}
      />

      {/* Dropdown de sugestões */}
      {showSuggestions && filteredVariables.length > 0 && (
        <div
          ref={dropdownRef}
          className="absolute z-50 w-72 rounded-md border bg-popover shadow-lg"
          style={{
            top: dropdownPosition.top,
            left: dropdownPosition.left,
          }}
        >
          <div className="p-2 border-b">
            <p className="text-xs font-medium text-muted-foreground">
              Selecione uma variável
            </p>
          </div>
          <div className="max-h-48 overflow-y-auto p-1">
            {filteredVariables.map((variable, index) => {
              const Icon = variable.icon;
              return (
                <button
                  key={variable.key}
                  type="button"
                  className={cn(
                    "w-full flex items-center gap-3 px-3 py-2 text-left rounded-sm transition-colors",
                    index === selectedIndex
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-muted"
                  )}
                  onClick={() => insertVariable(variable.key)}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">
                        {`{{${variable.key}}}`}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {variable.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="p-2 border-t">
            <p className="text-[10px] text-muted-foreground">
              <kbd className="px-1 py-0.5 bg-muted rounded text-[10px]">↑↓</kbd> navegar
              {" · "}
              <kbd className="px-1 py-0.5 bg-muted rounded text-[10px]">Enter</kbd> selecionar
              {" · "}
              <kbd className="px-1 py-0.5 bg-muted rounded text-[10px]">Esc</kbd> fechar
            </p>
          </div>
        </div>
      )}

      {/* Legenda de variáveis */}
      <p className="mt-2 text-xs text-muted-foreground">
        Digite <span className="font-mono bg-muted px-1 rounded">{"{{"}</span> para ver as variáveis disponíveis, ou use:
        <br />
        <span className="font-mono text-[11px] bg-muted px-1 rounded">{"{{nome}}"}</span>
        {" · "}
        <span className="font-mono text-[11px] bg-muted px-1 rounded">{"{{primeiro_nome}}"}</span>
        {" · "}
        <span className="font-mono text-[11px] bg-muted px-1 rounded">{"{{cidade}}"}</span>
        {" · "}
        <span className="font-mono text-[11px] bg-muted px-1 rounded">{"{{uf}}"}</span>
      </p>
    </div>
  );
}
