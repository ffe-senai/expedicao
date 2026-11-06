import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig, parseCores } from "../src/config.js";
import { blocksToSlots, clpToMachine, expeditionMetrics, opCode, orderFromMes, stationSteps } from "../src/translate.js";
import { createHub } from "../src/hub.js";

const cores = parseCores("1:preto,2:vermelho,3:azul");

test("código do pedido sempre como OP + número", () => {
  assert.equal(opCode(141), "OP141");
  assert.equal(opCode("OP141"), "OP141");
  assert.equal(opCode(0), undefined);
});

test("CLP: segurança caída = emergência; automático = produzindo; manual = parada", () => {
  assert.deepEqual(clpToMachine({ segurancaOK: true, chaveAutomatico: true, emergenciaAtivada: false }).status, "RUNNING");
  assert.deepEqual(clpToMachine({ segurancaOK: true, chaveAutomatico: false }).status, "IDLE");
  const e = clpToMachine({ segurancaOK: false, chaveAutomatico: true });
  assert.equal(e.status, "EMERGENCY");
  assert.equal(e.emergencyActive, true);
  assert.equal(e.safetyInterlockOk, false);
});

test("Gestor: só os blocos da expedição (storageId 2), posições 1 a 12, cor traduzida", () => {
  const slots = blocksToSlots(
    [
      { storageId: 1, position: 5, color: 1 },
      { storageId: 2, position: 3, color: 3, productionOrder: "OP141" },
      { storageId: 2, position: 1, color: 2, productionOrder: 142 },
      { storageId: 2, position: 40, color: 2 },
    ],
    cores,
  );
  assert.deepEqual(slots, [
    { position: 1, color: "vermelho", orderCode: "OP142" },
    { position: 3, color: "azul", orderCode: "OP141" },
  ]);
});

test("MES: pedido com parâmetros por nome e pelo índice do Node-RED", () => {
  const porNome = orderFromMes(
    { id: 7, trackingCode: "OP200", productCode: "BLOCO2", productName: "Bloco Simples", productionOrderStatusId: 2, dueDate: "2026-11-03T18:00:00Z", parameters: [{ key: "corAndar1", value: "2" }, { key: "corAndar2", value: "3" }, { key: "andares", value: "2" }, { key: "posicaoExpedicao", value: "5" }] },
    cores,
  );
  assert.deepEqual(porNome.colors, ["vermelho", "azul"]);
  assert.equal(porNome.position, 5);
  assert.equal(porNome.statusId, 2);
  const params = Array.from({ length: 10 }, (_, i) => ({ key: null, value: "0" }));
  params[1].value = "1"; // corAndar1
  params[8].value = "1"; // andares
  params[9].value = "4"; // posicaoExpedicao
  const porIndice = orderFromMes({ id: 8, code: "201", productCode: "BLOCO1", productName: "Bloco Simples", productionOrderStatusId: 1, parameters: params }, cores);
  assert.equal(porIndice.code, "OP201");
  assert.deepEqual(porIndice.colors, ["preto"]);
  assert.equal(porIndice.position, 4);
});

test("orderstate: a expedição (estação 4) ganhar e perder processo vira started e finished", () => {
  const st = (p) => ({ componentDetails: [{ componentId: 3, currentProcessId: null }, { componentId: 4, currentProcessId: p }] });
  assert.deepEqual(stationSteps(undefined, st(null)), []);
  assert.deepEqual(stationSteps(st(null), st(12)), ["moved-in", "started"]);
  assert.deepEqual(stationSteps(st(12), st(null)), ["finished", "moved-out"]);
});

test("métricas: magazine com 12 posições, aprovados e pedido atual vindo do CLP", () => {
  const m = expeditionMetrics({ slots: [{ position: 1 }], orders: [{ code: "OP1", statusId: 3 }, { code: "OP2", statusId: 2 }, { code: "OP3", statusId: 1, rawStatusId: 5 }], clp: { numeroPedido: 2 }, completedTimes: [] });
  assert.equal(m.pallet.capacity, 12);
  assert.equal(m.pallet.currentCount, 1);
  assert.equal(m.approvedTotal, 1);
  assert.equal(m.rejectedTotal, 1);
  assert.equal(m.currentOrderCode, "OP2");
});

test("hub: só avisa o que mudou, e pedido finalizado vira peça aprovada + completed", () => {
  const out = [];
  const hub = createHub({ cores, emit: (e) => out.push(e) });
  const po = (status) => ({ id: 1, trackingCode: "OP141", productCode: "BLOCO1", productName: "Bloco Simples", productionOrderStatusId: status, parameters: [] });
  hub.orders([po(2)]);
  assert.equal(out.filter((e) => e.type === "traceability.piece-scanned").length, 0); // histórico não vira evento
  hub.orders([po(3)]);
  assert.equal(out.filter((e) => e.type === "traceability.piece-scanned" && e.data.result === "APPROVED").length, 1);
  assert.ok(out.some((e) => e.type === "mes.order-event" && e.data.step === "completed"));
  assert.ok(out.every((e) => e.source === "gateway" && e.origin === "medido"));
});

test("hub: pedido que finaliza ainda na expedição fecha o ciclo (finished) antes do completed", () => {
  const out = [];
  const hub = createHub({ cores, emit: (e) => out.push(e) });
  const po = (status) => ({ id: 1, trackingCode: "OP141", productCode: "BLOCO1", productionOrderStatusId: status, parameters: [] });
  hub.orders([po(2)]);
  hub.orderState("OP141", { componentDetails: [{ componentId: 4, currentProcessId: null }] });
  hub.orderState("OP141", { componentDetails: [{ componentId: 4, currentProcessId: 9 }] });
  hub.orders([po(3)]);
  const steps = out.filter((e) => e.type === "mes.order-event").map((e) => e.data.step);
  assert.deepEqual(steps, ["moved-in", "started", "finished", "moved-out", "completed"]);
});

test("config: valor entre parênteses é lembrete, conta como não preenchido e aparece nos pendentes", () => {
  const cfg = loadConfig({ GATEWAY_TOKEN: "t", MES_URL: "http://mes", MES_USER: "(usuário que o professor passar)", MES_PASSWORD: "(senha)", GESTOR_URL: "(endereço)" });
  assert.equal(cfg.mes.user, undefined);
  assert.equal(cfg.mes.password, "");
  assert.equal(cfg.gestor, null); // endereço em parênteses = fonte desligada
  assert.ok(cfg.pendentes.includes("MES_USER"));
  assert.throws(() => loadConfig({ GATEWAY_TOKEN: "(invente um token)" }), /GATEWAY_TOKEN/);
});

