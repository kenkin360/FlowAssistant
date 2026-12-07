var Modules=Function.extend(Promise, function () {
	var _=this(Modules);
	Modules=_[Modules];

	function Modules(name) {
		if (name instanceof Function) {
			_['base'].call(this, name);
			return;
		}
		let resolve;
		let reject;
		_['base'].call(this, (done, fail) => {
			resolve=done;
			reject=fail;
		})(function () {
			let $this=_(this);
			$this.m_instances=(Resource.Module.Default.GetInstances()).map((resource) => [resource.GetName(), resource, 'Modules'===resource.GetName()?this:resource]);
			if (undefined===$this.m_instances.find((entry) => entry[0]==='Modules')) {
				$this.m_instances.push(['Modules', undefined, this]);
			}
			$this.m_versions=[];
			$this.m_startup=null;
			$this.m_resolve=resolve;
			$this.m_reject=reject;
		});
	}

	Modules.BundleUrl='https://esm.sh/gh/kenkin360/FlowAssistant/Bundle.js?raw';
	Modules.Default=new Modules();

	_['public'].Register=function (name, value) {
		let instances=_(this).m_instances;
		let instance=instances.findLast((entry) => entry[0]===name);
		if (undefined===instance) {
			instances.push([name, Resource.Module.Default.GetInstance(name), value]);
		}
		else {
			instance[1]=Resource.Module.Default.GetInstance(name);
			instance[2]=value;
		}
	};

	_['public'].Get=function (name) {
		let instance=_(this).m_instances.findLast((entry) => entry[0]===name);
		return undefined===instance?undefined:instance[2];
	};

	_['public'].GetInstances=function () {
		let instances=_(this).m_instances;
		return Resource.Module.Default.GetInstances().filter((resource) => {
			return instances.some((entry) => entry[1]===resource);
		});
	};

	_['public'].GetStartup=function () {
		return _(this).m_startup;
	};

	_['public'].LoadBundle=async function (hostUrl, onProgress) {
		onProgress?.({Key:'Bundle', File:'Bundle.js', Completed:1, Total:0, Value:null, Error:null});
		await this.Install({name:'Bundle', source:Modules.BundleUrl});
		let bundle=this.Get('Bundle');
		let total=bundle.Config.length+2;
		onProgress?.({Key:'Bundle', File:'Bundle.js', Completed:2, Total:total, Value:bundle, Error:null});
		let loaded={};
		let completed=2;
		for (let i=bundle.Config.length; i-->0; ) {
			let [name, url, readyMember]=bundle.Config[i];
			let progress={Key:name, File:url.split(/[?#]/)[0].split('/').pop(), Completed:completed, Total:total, Value:null, Error:null};
			onProgress?.(progress);
			try {
				await this.Install({name:name, source:url, readyMember:readyMember});
				loaded[name]=this.Get(name);
				completed++;
				onProgress?.({...progress, Completed:completed, Value:loaded[name]});
			}
			catch (error) {
				onProgress?.({...progress, Error:error});
				if (typeof ThrowHelper==='undefined') {
					throw error;
				}
				ThrowHelper.Throw(error);
			}
		}
		try {
			let sources=await loaded.SourceHelper.Parse(hostUrl);
			for (let [name, source] of sources) {
				if ((name==='Resource')||(name.split('/').at(-1)==='Resource.js')) {
					Resource.Module.Default.SetSource(source);
				}
				else {
					Resource.Module.Default.AddSource(name, source);
				}
			}
		}
		catch (error) {
			ThrowHelper.Report(error, 'Unable to read compiled source:');
		}
		return loaded;
	};

	_['public'].Initialize=function () {
		let $this=_(this);
		if (null==$this.m_startup) {
			$this.m_startup=(async () => {
				await $this.Install({name:'ExecuteScript', source:Bundle.SourceUrl('extensions/ExecuteScript.js')});
				await $this.Install({name:'DrawRectangle', source:Bundle.SourceUrl('extensions/DrawRectangle.js')});
				await $this.Install({name:'Upscale', source:Bundle.SourceUrl('extensions/Upscale.js')});
				$this.m_resolve();
			})().catch((error) => {
				$this.m_reject(error);
				throw error;
			});
		}
		return $this.m_startup;
	};

	_['protected'].Unload=function (name) {
		let instances=_(this).m_instances;
		let index=instances.findIndex((entry) => entry[0]===name);
		if (index>=0) {
			let [, resource, value]=instances[index];
			if (undefined!==value?.Dispose) {
				value.Dispose();
			}
			instances.splice(index, 1);
			if (undefined!==resource) {
				Resource.Module.Default.Remove(resource);
			}
		}
		globalThis[name]=undefined;
	};

	_['protected'].Load=async function (name, url, readyMember) {
		let resource=new Resource.Module(name, url, readyMember, true);
		let value=await resource;
		let instances=_(this).m_instances;
		let instance=instances.findLast((entry) => entry[0]===name);
		if (undefined===instance) {
			instances.push([name, resource, value]);
		}
		else {
			instance[1]=resource;
			instance[2]=value;
		}
		return value;
	};

	_['protected'].LoadSource=async function (name, source, readyMember) {
		let url=URL.createObjectURL(source);
		try {
			return await _(this).Load(name, url, readyMember);
		}
		finally {
			URL.revokeObjectURL(url);
		}
	};

	_['public'].Install=async function (args) {
		let name=args.name;
		if ((name==='Resource')||(name==='Modules')) {
			return `${name} is loaded by the application and cannot be replaced at runtime.`;
		}
		let instance=_(this).m_instances.findLast((entry) => entry[0]===name);
		let existing=undefined===instance?undefined:instance[1];
		if ((undefined!==existing)&&(false===existing.IsLoaded())) {
			return `Type was not loaded by Resource: ${name}`;
		}
		if (undefined===existing) {
			if (undefined!==globalThis[name]) {
				return `Type was not loaded by Resource: ${name}`;
			}
		}
		let previous=undefined===existing?null:existing.GetSource();
		let previousReadyMember=undefined===existing?undefined:existing.GetReadyMember();
		let previousValue=globalThis[name];
		let previousService=undefined===instance?undefined:instance[2];
		let source=args.source;
		if ((args.sourceType==='javascript')||(args.sourceType==='js')||(args.sourceType==='text')) {
			source=new Blob([source], {type:'text/javascript'});
		}
		try {
			if (source instanceof Blob) {
				await _(this).LoadSource(name, source, args.readyMember);
			}
			else {
				await _(this).Load(name, source, args.readyMember);
			}
			if (undefined!==existing) {
				if (undefined!==previousService?.Dispose) {
					previousService.Dispose();
				}
			}
			_(this).m_versions.push([name, previous, previousReadyMember]);
			return `${name} loaded. Reversible installations: ${_(this).m_versions.length}.`;
		}
		catch (error) {
			if (previousValue!==globalThis[name]) {
				if (null!=previous) {
					await _(this).LoadSource(name, previous, previousReadyMember);
				}
				else {
					_(this).Unload(name);
				}
			}
			ThrowHelper.Throw(error);
		}
	};

	_['public'].Rollback=async function () {
		let version=_(this).m_versions.at(-1);
		if (undefined===version) {
			return 'No module installation to restore.';
		}
		let [name, previous, previousReadyMember]=version;
		_(this).Unload(name);
		if (null!=previous) {
			await _(this).LoadSource(name, previous, previousReadyMember);
		}
		_(this).m_versions.pop();
		return `Restored ${name}. Reversible installations: ${_(this).m_versions.length}.`;
	};

	_['public'].Invoke=async function (methodName, args, input) {
		let parts=String(methodName).split('.');
		await this.Initialize();
		let target=this.Get(parts[0]);
		return await target[parts[1]].call(target, args, input);
	};

	_['protected'].m_instances=null;
	_['protected'].m_versions=null;
	_['protected'].m_startup=null;
	_['protected'].m_resolve=null;
	_['protected'].m_reject=null;
});
