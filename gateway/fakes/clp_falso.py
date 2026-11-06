"""
CLP FALSO para testar o gateway (precisa de: pip install python-snap7).
Imita o CLP do Estoque com o DB9 e o DB103 nos MESMOS endereços do Node-RED da mesa.
Rode:  python fakes/clp_falso.py   (porta 102; no Linux precisa de sudo, ou use a porta 1102 com PLC_PORT)
A cada 20 s simula uma emergência de 4 s; a chave fica em AUTOMÁTICO; o stopper pisca quando chega peça.
"""
import sys, time
import snap7
from snap7.type import SrvArea

porta = int(sys.argv[1]) if len(sys.argv) > 1 else 102
db9 = bytearray(120)
db103 = bytearray(40)

def bit(buf, byte, b, valor):
    buf[byte] = (buf[byte] | (1 << b)) if valor else (buf[byte] & ~(1 << b))

srv = snap7.server.Server()
srv.register_area(SrvArea.DB, 9, db9)
srv.register_area(SrvArea.DB, 103, db103)
srv.start(tcp_port=porta)
print(f"[clp falso] ouvindo na porta {porta} (DB9 e DB103)")
t = 0
try:
    while True:
        t += 1
        emergencia = (t % 40) >= 36            # 4 s de emergência a cada 20 s
        bit(db103, 0, 1, not emergencia)       # segurancaOK
        bit(db103, 0, 5, True)                 # chaveAutomatico
        bit(db103, 6, 0, (t % 10) < 3)         # pecaStopper
        bit(db103, 12, 1, (t % 10) < 6)        # atuadorOcupado
        db103[10:12] = (300 + t // 20).to_bytes(2, "big")  # numeroPedido (W10)
        db103[8:10] = (1 + (t // 20) % 12).to_bytes(2, "big")  # posicaoGuardar (W8)
        bit(db9, 110, 0, emergencia)           # emergenciaAtivada
        time.sleep(0.5)
except KeyboardInterrupt:
    srv.stop()
