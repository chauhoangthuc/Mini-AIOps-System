import {test} from 'node:test';
import assert from 'node:assert/strict';
import {config} from '../src/config.js';
import {parseDeviceQuery} from '../src/modules/devices.js';
import {canReadDevices} from '../src/modules/auth.js';
test('page defaults and filters',()=>{assert.deepEqual(parseDeviceQuery(new URLSearchParams('online=true&page=2&q=demo')),{page:2,q:'demo',online:true});assert.equal(parseDeviceQuery(new URLSearchParams()).page,1);});
test('invalid filters denied',()=>{for(const q of ['page=0','page=1.5','page=NaN','online=yes'])assert.throws(()=>parseDeviceQuery(new URLSearchParams(q)));});
test('conservative read permission',()=>{assert.equal(canReadDevices({userId:'u',organizationId:'o',roles:['IT Operator']}),true);for(const roles of [[],['Auditor'],['unknown']])assert.equal(canReadDevices({userId:'u',organizationId:'o',roles}),false);});
test('local-only config fails closed',()=>{assert.throws(()=>config({}));assert.throws(()=>config({DATABASE_URL:'postgres://fixture',HOST:'0.0.0.0'}));assert.equal(config({DATABASE_URL:'postgres://fixture'}).host,'127.0.0.1');});
