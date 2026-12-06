var Modules=Function.extend(Object, function () {
	var _=this(Modules);
	Modules=_[Modules];

	function Modules() {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_services=new Map();
		$this.m_versions=[];
		$this.m_startup=null;
		$this.m_services.set('Modules', this);
		$this.m_services.set('Resource', Resource.Module.Default);
	}

	Modules.BundleUrl='https://esm.sh/gh/kenkin360/FlowAssistant/Bundle.js?raw';

	_['public'].Register=function (name, value) {
		_(this).m_services.set(name, value);
	};

	_['public'].GetStartup=function () {
		return _(this).m_startup;
	};

	_['public'].LoadBundle=async function (hostUrl, onProgress) {
		onProgress?.({Key:'Bundle', File:'Bundle.js', Completed:1, Total:0, Value:null, Error:null});
		let bundle=await this.Load('Bundle', Modules.BundleUrl);
		let total=bundle.Config.length+2;
		onProgress?.({Key:'Bundle', File:'Bundle.js', Completed:2, Total:total, Value:bundle, Error:null});
		let loaded=await this.LoadKnown(bundle.Config, (progress) => onProgress?.({...progress, Completed:progress.Completed+2, Total:total}));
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

	_['public'].LoadKnown=async function (entries, onProgress) {
		let loaded={};
		let total=entries.length;
		let completed=0;
		for (let i=total; i-->0; ) {
			let [name, url, readyMember]=entries[i];
			let progress={Key: name, File: url.split(/[?#]/)[0].split('/').pop(), Completed: completed, Total: total, Value: null, Error: null};
			onProgress?.(progress);
			try {
				let value=await this.Load(name, url, readyMember);
				loaded[name]=value;
				completed++;
				onProgress?.({...progress, Completed: completed, Value: value});
			}
			catch (error) {
				onProgress?.({...progress, Error: error});
				if (typeof ThrowHelper==='undefined') {
					throw error;
				}
				ThrowHelper.Throw(error);
			}
		}
		return loaded;
	};

	_['public'].Initialize=function () {
		let $this=_(this);
		if (null==$this.m_startup) {
			$this.m_startup=(async () => {
				await $this.Load('ExecuteScript', Bundle.SourceUrl('extensions/ExecuteScript.js'));
				await $this.Load('DrawRectangle', Bundle.SourceUrl('extensions/DrawRectangle.js'));
				await $this.Load('Upscale', Bundle.SourceUrl('extensions/Upscale.js'));
			})().catch((error) => {
				$this.m_startup=null;
				ThrowHelper.Throw(error);
			});
		}
		return $this.m_startup;
	};

	_['protected'].Unload=function (name) {
		let value=_(this).m_services.get(name);
		let resource=Resource.Module.Default.GetInstance(name);
		if (undefined!==value?.Dispose) {
			value.Dispose();
		}
		_(this).m_services.delete(name);
		if (undefined!==resource) {
			Resource.Module.Default.Remove(resource);
		}
		globalThis[name]=undefined;
	};

	_['public'].Load=async function (name, url, readyMember) {
		let value=await new Resource.Module(name, url, readyMember);
		_(this).m_services.set(name, value);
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
		if (name==='Resource') {
			return 'Resource is loaded by the application and cannot be replaced at runtime.';
		}
		let existing=Resource.Module.Default.GetInstance(name);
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
		let previousService=_(this).m_services.get(name);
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
		await this.GetStartup();
		let target=_(this).m_services.get(parts[0]);
		return await target[parts[1]].call(target, args, input);
	};

	_['protected'].m_services=null;
	_['protected'].m_versions=null;
	_['protected'].m_startup=null;
});
