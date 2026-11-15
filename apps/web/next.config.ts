import type { NextConfig } from 'next';
const config:NextConfig={serverExternalPackages:['@cine/intelligence'],transpilePackages:['@cine/contracts','@cine/map-engine'],agentRules:false,devIndicators:false}; export default config;
