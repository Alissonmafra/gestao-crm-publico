import { useState, useRef } from 'react';
import Papa from 'papaparse';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Upload, FileSpreadsheet, X, AlertCircle, Download } from 'lucide-react';

export interface ParsedContact {
  name: string;
  phone: string;
  email: string;
  city: string;
  uf: string;
  raw: Record<string, string>;
}

interface CsvUploadFieldProps {
  onParsed: (contacts: ParsedContact[], fileName: string) => void;
  onClear: () => void;
}

export function CsvUploadField({ onParsed, onClear }: CsvUploadFieldProps) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedCount, setParsedCount] = useState(0);
  const [invalidCount, setInvalidCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const normalizePhone = (phone: string): string => {
    if (!phone) return '';
    // Remove tudo que não for número
    return phone.replace(/\D/g, '');
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setFileName(file.name);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      delimiter: '', // auto-detect (handles both , and ;)
      complete: (results) => {
        const data = results.data as Record<string, string>[];
        
        if (data.length === 0) {
          setError('Arquivo CSV vazio ou inválido');
          setParsedCount(0);
          setInvalidCount(0);
          return;
        }

        let invalidRows = 0;
        const parsed: ParsedContact[] = [];

        data.forEach((row) => {
          // Tentar encontrar o telefone em várias colunas possíveis
          const phoneValue = row.telefone || row.phone || row.celular || row.whatsapp || row.Telefone || row.Phone || row.Celular || row.WhatsApp || '';
          const phone = normalizePhone(phoneValue);

          if (!phone) {
            invalidRows++;
            return;
          }

          parsed.push({
            name: row.nome || row.name || row.Nome || row.Name || '',
            phone,
            email: row.email || row.Email || row['e-mail'] || row['E-mail'] || '',
            city: row.cidade || row.city || row.Cidade || row.City || '',
            uf: row.uf || row.UF || row.estado || row.Estado || row.state || row.State || '',
            raw: row,
          });
        });

        setParsedCount(parsed.length);
        setInvalidCount(invalidRows);

        if (parsed.length === 0) {
          setError('Nenhum contato válido encontrado. Verifique se a coluna "telefone" existe.');
        } else {
          onParsed(parsed, file.name);
        }
      },
      error: (err) => {
        setError(`Erro ao processar CSV: ${err.message}`);
        setParsedCount(0);
        setInvalidCount(0);
      },
    });
  };

  const handleClear = () => {
    setFileName(null);
    setParsedCount(0);
    setInvalidCount(0);
    setError(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    onClear();
  };

  const handleDownloadTemplate = () => {
    const headers = ['telefone', 'nome', 'email', 'cidade', 'uf'];
    const exampleRow = ['5511999999999', 'João Silva', 'joao@email.com', 'São Paulo', 'SP'];
    const csvContent = [headers.join(','), exampleRow.join(',')].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'modelo_contatos.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <Label>Lista de destinatários (CSV)</Label>
      
      {!fileName ? (
        <div className="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-primary/50 transition-colors">
          <Input
            ref={inputRef}
            type="file"
            accept=".csv"
            onChange={handleFile}
            className="hidden"
            id="csv-upload"
          />
          <label htmlFor="csv-upload" className="cursor-pointer">
            <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm font-medium">Clique para selecionar um arquivo CSV</p>
            <p className="text-xs text-muted-foreground mt-1">
              Colunas esperadas: telefone, nome, email, cidade, UF
            </p>
          </label>
        </div>
      ) : (
        <div className="border border-border rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-primary" />
              <span className="text-sm font-medium">{fileName}</span>
            </div>
            <Button variant="ghost" size="sm" onClick={handleClear}>
              <X className="w-4 h-4" />
            </Button>
          </div>

          {error ? (
            <div className="flex items-center gap-2 text-destructive text-sm">
              <AlertCircle className="w-4 h-4" />
              {error}
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Contatos válidos:</span>
                <span className="font-semibold text-green-600">{parsedCount}</span>
              </div>
              {invalidCount > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Linhas ignoradas (sem telefone):</span>
                  <span className="font-semibold text-orange-500">{invalidCount}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          O arquivo deve ter uma coluna "telefone" (obrigatório). Colunas opcionais: nome, email, cidade, uf
        </p>
        <Button 
          type="button" 
          variant="link" 
          size="sm" 
          className="text-xs h-auto p-0"
          onClick={handleDownloadTemplate}
        >
          <Download className="w-3 h-3 mr-1" />
          Baixar modelo
        </Button>
      </div>
    </div>
  );
}
