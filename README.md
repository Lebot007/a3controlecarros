# ParkSim — Simulador de Estacionamento com Banco de Dados

Projeto acadêmico (Disciplina: Banco de Dados — Desafio A3, trilha Oracle
Academy: Database Design): simulação de entrada e saída de veículos com
painel administrativo, usando um banco relacional real (PostgreSQL via
Supabase) com persistência dos dados por conta (Auth + Row Level Security).

Site publicado: https://lebot007.github.io/a3controlecarros/

Acesso administrativo (dados fictícios, uso de teste):
- E-mail: admin@parksim.com
- Senha: admin123

## Entrega da A3

| Arquivo | Conteúdo |
| --- | --- |
| `entrega/ParkSim_A3_Documento_Projeto.docx` | Documento de projeto: requisitos e regras de negócio, modelagem conceitual (DER), modelagem lógica e normalização (3FN), integridade referencial, SQL e diagramas |
| `entrega/ParkSim_A3_Apresentacao.pptx` | Slides da apresentação final |
| `entrega/ParkSim_Guia_Estrutura_Supabase.pdf` | Guia de estudo do grupo: tabelas, colunas, chaves, índices, function, trigger, políticas RLS, consultas e perguntas de treino |
| `database/parksim_schema.sql` | Script `.sql` único e executável: DDL (CREATE/ALTER TABLE, índices, TRIGGER, RLS) + migração idempotente + DML (INSERT/UPDATE/DELETE) + DQL (SELECT com JOINs e agregações) |

## Estrutura

```
projeto/
├── index.html                  # aplicação web (GitHub Pages)
├── style.css
├── js/
│   ├── config.js               # configuração da simulação e do Supabase
│   ├── supabase.js             # cliente Supabase
│   ├── banco.js                # camada de acesso a dados (INSERT/UPDATE/SELECT/DELETE)
│   ├── simulacao.js            # motor da simulação do pátio
│   ├── ui.js                   # interface, painel e exportação em PDF
│   └── app.js                  # integração (auth + simulação + painel)
├── database/
│   └── parksim_schema.sql      # script único do banco (DDL + migração + DML + DQL)
└── entrega/
    ├── ParkSim_A3_Documento_Projeto.docx
    ├── ParkSim_A3_Apresentacao.pptx
    └── ParkSim_Guia_Estrutura_Supabase.pdf
```

## Banco de dados

O script `database/parksim_schema.sql` cria as tabelas `cliente`, `veiculo`,
`funcionario`, `tipo_vaga`, `vaga` e `movimentacao`, com chaves estrangeiras,
trigger de cálculo de tempo/valor na saída, políticas de segurança (RLS) por
conta e a carga inicial de homologação, além das consultas estratégicas com
JOIN. Para reproduzir o banco usado pelo site, execute o script no SQL Editor
de um projeto Supabase e configure a URL/chave em `js/config.js`.

## Tarifas por tipo de vaga

| Tipo | Vagas | Tarifa |
| --- | --- | --- |
| Comum | 1, 2, 3, 8 | R$ 6,00/h |
| Coberta | 4, 5 | R$ 9,00/h |
| PCD | 6 | Isenta (R$ 0,00) |
| Idoso | 7 | Isenta (R$ 0,00) |

O valor é calculado pela trigger `trg_calcular_saida`: `(tempo em minutos / 60) x tarifa por hora da vaga`.
Por isso os carros das vagas PCD e Idoso saem com R$ 0,00. O mapa, o painel e o PDF mostram o tipo
de cada vaga (lido do banco, `vaga JOIN tipo_vaga`) e marcam esses valores como isentos.
