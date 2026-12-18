import csv
import io
from decimal import Decimal
from html.parser import HTMLParser

from src.course_case import comparison
from src.market import ROOT


class ResultTable(HTMLParser):
    def __init__(self):
        super().__init__()
        self.inside = False
        self.values = []

    def handle_starttag(self, tag, attrs):
        if tag == 'table':
            self.inside = dict(attrs).get('class') == 'money'

    def handle_endtag(self, tag):
        if tag == 'table':
            self.inside = False

    def handle_data(self, data):
        if self.inside and data.strip():
            self.values.append(data.strip().replace(',', '').replace('−', '-'))


def test_course_experiment_matches_report():
    table = comparison()
    assert table == (ROOT / 'output/tables/合成复盘.csv').read_text(encoding='utf-8-sig')
    rows = list(csv.reader(io.StringIO(table)))[1:]
    assert len(rows) == 4 and rows[0][1:] == rows[2][1:]
    assert [int(r[1]) for r in rows] == [3, 0, 3, 2]
    report = (ROOT / 'report/项目说明.html').read_text(encoding='utf8')
    parser = ResultTable()
    parser.feed(report)
    cells = parser.values[6:]
    assert len(cells) == 24
    for i, row in enumerate(rows):
        assert cells[6*i+1:6*i+6] == row[1:]
    for index in [3, 4]:
        difference = abs(Decimal(rows[3][index]) - Decimal(rows[0][index]))
        assert f'{difference:,.2f} 元' in report
