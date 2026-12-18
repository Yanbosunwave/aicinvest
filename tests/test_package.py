from src.package import sensitive


def test_archive_checks_token_boundaries():
    assert not sensitive(b'https://investor.sandisk.com/news/sandisk-reports-fiscal-first-quarter-2027-financial-results')
    token=b'sk-'+b'A'*32
    for prefix in (b'',b'Bearer ',b'=',b'"',b'\n',b'/'):
        assert sensitive(prefix+token)
    assert sensitive(b'OPENAI_API_KEY='+b'A'*24)
    assert sensitive(b'https://' + b'user' + b':password@example.org/')
