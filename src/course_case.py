"""Offline, deterministic audit of the two simulated books. No live orders or model calls."""
import csv
import io
import sys
from .ledger import attribution, proposals, replay


def comparison():
    approved = {o['t']: dict(status='批准', qty=o['qty']) for o in proposals()}
    rejected = dict(approved, **{'00981': dict(status='拒绝', qty=0)})
    base = replay({})
    same = replay(approved)
    partial = replay(rejected)
    assert base['AI'] == same['AI'] == same['CIO'] == partial['AI']
    assert not base['CIO']['fills']
    assert {f['t'] for f in partial['CIO']['fills']} == {'300308', 'NVDA'}
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator='\n')
    writer.writerow(['合成情景', '成交笔数', '期末净值_元', '累计费用_元', '净损益_元', '持仓同步跌20%_元'])
    for label, book in [('AI按原案', base['AI']), ('CIO未批准任何提案', base['CIO']),
                        ('CIO全部批准', same['CIO']), ('CIO仅拒绝00981', partial['CIO'])]:
        a = attribution(book)
        amounts = (book['nav'], a['cost'], a['change'], a['stress'])
        writer.writerow([label, len(book['fills']), *(f'{v or 0:.2f}' for v in amounts)])
    return buf.getvalue()


if __name__ == '__main__':
    sys.stdout.buffer.write(comparison().encode('utf-8'))
