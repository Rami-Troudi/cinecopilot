import {Suspense} from 'react';
import {FundingPage} from '../../components/workspace-pages';
export default function Page(){return <Suspense fallback={<div className="page-content">Chargement…</div>}><FundingPage/></Suspense>;}
