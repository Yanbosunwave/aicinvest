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
    for line in git(root,'rev-list','--objects','--all','--reflog').splitlines():
        obj=line.split()[0].decode()
        content=git(root,'cat-file','-p',obj)
        # The original scanner regression test contained the literal example.org
        # dummy URL. Only that immutable blob and that one string were reviewed.
        if obj=='ca1b08a0146771973d2966f51e21e727d44d2ac5':
            content=content.replace(b'https://user'+b':password@example.org/',b'',1)
        if sensitive(content):raise SystemExit('Inspect object '+obj)
    with tempfile.TemporaryDirectory(dir=root/'.state') as tmp:
        zpath=Path(tmp)/target.name
        with zipfile.ZipFile(zpath,'w',zipfile.ZIP_DEFLATED) as z:
            for p in files:
                rel=p.relative_to(root)
                if p.is_symlink() or rel.name in {'.env','secrets.json'} or p.suffix in {'.key','.pem','.sqlite','.lock'} or sensitive(p.read_bytes()):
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
