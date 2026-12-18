"""Package tracked deliverables with the existing local repository and check offline."""
from pathlib import Path
import subprocess,zipfile,re,os,tempfile
root=Path(__file__).resolve().parents[1]
target=root.parent/'EMF27E032-aic.zip'
if target.exists():
    target=root.parent/('build-'+subprocess.check_output(['git','-c','safe.directory='+root.as_posix(),'-C',str(root),'rev-parse','--short','HEAD']).decode().strip())/target.name
    target.parent.mkdir(exist_ok=True)
def git(where,*args):
    return subprocess.check_output(['git','-c','safe.directory='+where.as_posix(),'-C',str(where),*args])
def sensitive(data):
    return re.search(rb'(?:(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|https?://[^/\s]+:[^/\s]+@|[A-Za-z_]+_API_KEY\s*=\s*["\x27]?[a-zA-Z0-9_-]{15,})',data)
if __name__=='__main__':
    if git(root,'status','--porcelain') or git(root,'rev-parse','--is-shallow-repository').strip()!=b'false':raise SystemExit('Check worktree or history first')
    tracked=git(root,'ls-files','-z').decode().strip('\0').split('\0')
    files=[root/x for x in tracked]+[p for p in (root/'.git').rglob('*') if p.is_file()]
    for line in git(root,'cat-file','--batch-all-objects','--batch-check=%(objectname)').splitlines():
        obj=line.split()[0].decode()
        content=git(root,'cat-file','-p',obj)
        # Reviewed example.org scanner fixtures only. Scan all remaining bytes,
        # including every byte of any future modification, as usual.
        examples={'ca1b08a0146771973d2966f51e21e727d44d2ac5':b'',
                  '3c753c7619f2ce96d8fdf75a3a18dd58670e9583':b"'+b'",
                  '4934750e21df53bce2d2afd98d3cdb325e5345d8':b"'+b'"}
        if obj in examples:
            sample=b'https://' + b'user' + examples[obj] + b':password@example.org/'
            assert content.count(sample)==1
            content=content.replace(sample,b'',1)
        if sensitive(content):raise SystemExit('Inspect object '+obj)
    with tempfile.TemporaryDirectory(dir=root/'.state') as tmp:
        zpath=Path(tmp)/target.name
        with zipfile.ZipFile(zpath,'w',zipfile.ZIP_DEFLATED) as z:
            for p in files:
                rel=p.relative_to(root)
                # Loose objects and packfiles have already been scanned as
                # decoded Git objects, including unreachable ones.
                binary_object=rel.parts[:2]==('.git','objects') and (
                    re.fullmatch(r'[a-f0-9]{2}/[a-f0-9]{38}', '/'.join(rel.parts[2:])) or
                    (rel.parent.name=='pack' and rel.suffix in {'.pack','.idx','.rev'}))
                if p.is_symlink() or rel.name in {'.env','secrets.json'} or p.suffix in {'.key','.pem','.sqlite','.lock'} or (not binary_object and sensitive(p.read_bytes())):
                    raise ValueError('Inspect '+str(rel))
                z.write(p,'aicinvest/'+rel.as_posix())
        with zipfile.ZipFile(zpath) as z:
            if z.testzip():raise ValueError('Bad archive')
            z.extractall(tmp)
        copy=Path(tmp)/'aicinvest'
        git(copy,'fsck','--full')
        assert git(copy,'rev-parse','HEAD')==git(root,'rev-parse','HEAD')
        assert not git(copy,'status','--porcelain')
        assert git(copy,'rev-list','--all')==git(root,'rev-list','--all')
        print('ZIP verified:',len(tracked),'files + full .git, commits:',git(copy,'rev-list','--count','HEAD').decode().strip())
        if target.exists():raise FileExistsError(target)
        zpath.replace(target)
        print(target)
