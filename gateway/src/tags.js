/**
 * Sinais do CLP que o gateway LÊ (nunca escreve). Endereços tirados do Node-RED da própria mesa
 * (aba ESTOQUE, nó "s7 endpoint"): o CLP do Estoque espelha no DB103 os sinais da Expedição,
 * pela comunicação entre CLPs (manual, capítulo "Comunicação entre CLPs").
 */
export const TAGS = {
  // Expedição (DB103)
  segurancaOK: "DB103,X0.1",
  alimentadorAvancado: "DB103,X0.2",
  alimentadorRecuado: "DB103,X0.3",
  sensorVacuo: "DB103,X0.4",
  chaveAutomatico: "DB103,X0.5",
  botaoVerde: "DB103,X0.6",
  botaoVermelho: "DB103,X0.7",
  pecaStopper: "DB103,X6.0",
  posicaoGuardar: "DB103,W8",
  numeroPedido: "DB103,W10",
  atuadorPosicaoOK: "DB103,X12.0",
  atuadorOcupado: "DB103,X12.1",
  esteira1: "DB103,X20.2",
  esteira2: "DB103,X20.3",
  posicaoAtuador: "DB103,W28",
  // Estado geral, no DB9 do Estoque (emergência acionada na bancada)
  emergenciaAtivada: "DB9,X110.0",
};
