"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const index_1 = require("../dist/index");
// Usage of dist means we should build again before running this.
// But technically in node we can import src if we use ts-node, but I am forcing dist usage to match real world.
// Mock NextRequest and NextResponse for testing behavior
class NextRequest {
    constructor(url, method) {
        this.url = url;
        this.method = method;
        this.headers = new Map();
    }
}
// We need to Mock the config loader behavior because we don't have audit.conf.ts
// effectively we can set a global or mock the module if possible.
// Since we are running a script, we can rely on `loadConfig` behavior fallback
// or creating a dummy audit.conf.js in cwd.
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const dummyConfigPath = path_1.default.resolve(process.cwd(), 'audit.conf.js');
class TestController {
    async deleteUser(req) {
        console.log('  -> Controller: deleteUser called');
        return { success: true, deletedId: 101, name: 'Deleted User' };
    }
    async createPost(req) {
        console.log('  -> Controller: createPost called');
        // Simulate a response object
        return { status: 201, json: () => ({ id: 202, title: 'New Post' }) };
        // Note: Real Response object logic in decorator uses .clone(), so this mock is imperfect 
        // but sufficient if we just want to see if it runs without crashing.
    }
}
__decorate([
    (0, index_1.Audit)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], TestController.prototype, "deleteUser", null);
__decorate([
    (0, index_1.Audit)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], TestController.prototype, "createPost", null);
async function runTest() {
    // 1. Create dummy config
    fs_1.default.writeFileSync(dummyConfigPath, `
        module.exports = {
            database: { url: 'mysql://mock:3306/db' },
            debug: true,
            testMode: true
        };
    `);
    console.log('Created dummy audit.conf.js');
    try {
        const controller = new TestController();
        console.log('\n--- Test 1: DELETE ---');
        const req1 = new NextRequest('http://api.test/users/101', 'DELETE');
        // @ts-ignore
        await controller.deleteUser(req1);
        console.log('\n--- Test 2: POST ---');
        const req2 = new NextRequest('http://api.test/posts', 'POST');
        // @ts-ignore
        await controller.createPost(req2);
        console.log('\n--- Test 3: PATCH ---');
        const req3 = new NextRequest('http://api.test/users/101', 'PATCH');
        // @ts-ignore
        await controller.createPost(req3); // Reuse createPost for simplicity as it returns data
    }
    catch (e) {
        console.error('Test Failed:', e);
    }
    finally {
        // Cleanup
        if (fs_1.default.existsSync(dummyConfigPath)) {
            fs_1.default.unlinkSync(dummyConfigPath);
            console.log('Removed dummy audit.conf.js');
        }
    }
}
runTest();
