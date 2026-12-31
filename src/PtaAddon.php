<?php
declare(strict_types=1);
require_once __DIR__.'/Updates.php';
require_once __DIR__.'/version.php';

/**
 * Workspace-wide, declarative model pack. Browser and worker code ship in the
 * reviewed application release. The installer never writes uploaded code,
 * calls external services, or interprets user-provided paths or class names.
 */
final class PtaAddon {
    // '@' is outside FieldModule::slug's alphabet. Existing formula packages
    // can keep their IDs, including a user formula named "automated-pta".
    public const SLOT='@automated-pta';
    private const BUNDLED=__DIR__.'/../public/samples/automated-pta.opmodule.json';
    private const APPROVED_SHA256='1f540b9473c86b224664cbf604792a723439b5c07f9ec5a596ffd8078c87cceb';

    /** Pin complete bytes to this release. The uploaded file cannot select
     * its own authority, digest algorithm, engine, model names or version. */
    public static function read(mixed $raw): array {
        if (!is_string($raw) || strlen($raw)>24576 || !hash_equals(self::APPROVED_SHA256,hash('sha256',$raw)))
            throw new InvalidArgumentException('Use the original Automated PTA package for this release.');
        $pack=json_decode($raw,true,8,JSON_THROW_ON_ERROR);
        if (version_compare(OILPIXELS_VERSION,$pack['minimum_platform'],'<'))
            throw new InvalidArgumentException('Update Oil Pixels before installing Automated PTA.');
        return $pack;
    }

    /** An unreadable or incompatible row fails closed, without blocking login.
     * Keep its fingerprint available so the installer can explicitly remove it. */
    public static function status(): array {
        $row=one('SELECT version,manifest FROM sf_modules WHERE slug=?',[self::SLOT]);
        $pack=null;
        if ($row) {
            try { $pack=self::read($row['manifest']); }
            catch (InvalidArgumentException) { /* Stale package, disabled until replaced. */ }
            if (($pack['version']??null)!==$row['version']) $pack=null;
        }
        return ['installed'=>$pack!==null,'models'=>$pack['models']??[],
            'recorded'=>$row!==null,'version'=>$row['version']??null,
            'digest'=>$row?hash('sha256',$row['manifest']):''];
    }

    /** Called only after session, CSRF and migration checks. Any signed-in
     * viewer can inspect the active model IDs. All writes require installer
     * identity, exact reviewed bytes and explicit confirmation. */
    public static function request(array $d): array {
        global $db,$user;
        $op=choice($d['op']??'',['status','preview','install','remove'],'PTA operation');
        if ($op==='status') return self::status();
        if (!empty($user['guest'])) fail('Guest demo is read-only.',403);
        requireInstaller();

        if ($op!=='remove') {
            if (($d['bundled']??false)===true) {
                if (array_key_exists('source',$d)) fail('Choose one package source.');
                $raw=is_readable(self::BUNDLED)?file_get_contents(self::BUNDLED):false;
            } else $raw=$d['source']??null;
            $pack=self::read($raw);
            if ($op==='preview') return ['package'=>$pack,'digest'=>self::APPROVED_SHA256];
        }
        if (($d['confirm']??null)!==true || !is_string($d['digest']??null))
            fail('Review the package and confirm your choice.',409);
        if (!lockWorkspace()) fail('Another installation or upgrade is in progress.',409);
        $state=self::status();
        $expected=$op==='install'?self::APPROVED_SHA256:$state['digest'];
        if (!hash_equals($expected,$d['digest']) || ($op==='install')===$state['recorded'] ||
            ($op==='remove' && ($d['version']??null)!==$state['version']))
            fail('The module changed. Reopen Administration and review it again.',409);

        $db->beginTransaction();
        if ($op==='install') {
            $version=$pack['version'];
            query('INSERT INTO sf_modules(slug,version,manifest,modified_by,modified_at) VALUES(?,?,?,?,?)',
                [self::SLOT,$version,$raw,$user['id'],gmdate('Y-m-d H:i:s')]);
        } else {
            $version=$state['version'];
            $result=query('DELETE FROM sf_modules WHERE slug=? AND version=?',[self::SLOT,$version]);
            if ($result->rowCount()!==1) {
                $db->rollBack();
                fail('The module changed. Reopen Administration and review it again.',409);
            }
        }
        audit($op==='install'?'Module installed':'Module removed','Automated PTA '.$version,
            ['id'=>'automated-pta','format'=>'oilpixels.pta/1','sha256'=>$expected]);
        $db->commit();
        return self::status();
    }
}
