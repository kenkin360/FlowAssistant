var Modules=Function.extend(Object, function () {
	var _=this(Modules);
	Modules=_[Modules];

	function Modules() {
		_['base'].apply(this, arguments);
		_(this).m_versions=[];
	}

	Modules.Default=new Modules();

	_['public'].Register=function (name, value) {
		let resource=((Resource.Module).Default).GetInstance(name);
		if (undefined===resource) {
			throw new Error('Module not found: '+name);
		}
		resource.SetValue(value);
	};

	_['public'].Get=function (name) {
		return (((Resource.Module).Default).GetInstance(name))?.GetValue();
	};

	_['public'].GetList=function () {
		return ((Resource.Module).Default).List();
	};

	_['public'].GetInstances=function () {
		return (((Resource.Module).Default).GetInstances()).filter((resource) => resource.IsLoaded());
	};

	_['public'].ReadAsync=function (name) {
		return ((Resource.Module).Default).ReadAsync(name);
	};

	_['public'].InitializeAsync=async function () {
		for (let names=['ExecuteScript', 'Upscale', 'DrawRectangle'], i=names.length; i-->0; ) {
			try {
				await this.InstallAsync({name: names[i], source: Bundle.SourceUrl('extensions/'+names[i]+'.js')});
			}
			catch (error) {
				ThrowHelper.Throw(error);
			}
		}
	};

	_['protected'].Unload=function (name) {
		let resource=((Resource.Module).Default).GetInstance(name);
		if (undefined!==resource) {
			((resource.GetValue())?.Dispose)?.();
			resource.Dispose();
			((Resource.Module).Default).Remove(resource);
		}
		globalThis[name]=undefined;
	};

	_['protected'].LoadAsync=async function (name, source) {
		let url=source instanceof Blob?URL.createObjectURL(source):source;
		try {
			return await (Resource.Module).CreateAsync(name, url);
		}
		finally {
			if (source instanceof Blob) {
				URL.revokeObjectURL(url);
			}
		}
	};

	_['protected'].GetInstallError=function (name) {
		if ((name==='Resource')||(name==='Modules')) {
			return name+' is loaded by the application and cannot be replaced at runtime.';
		}
		let existing=((Resource.Module).Default).GetInstance(name);
		if (undefined!==existing) {
			if (false===existing.IsLoaded()) {
				return 'Type was not loaded by Resource: '+name;
			}
		}
		else if (undefined!==globalThis[name]) {
			return 'Type was not loaded by Resource: '+name;
		}
		return null;
	};

	_['protected'].ReplaceAsync=async function (name, source, existing) {
		let previousService=existing?.GetValue();
		await _(this).LoadAsync(name, source);
		if (previousService!==globalThis[name]) {
			(previousService?.Dispose)?.();
		}
		existing?.Dispose();
		if (undefined!==existing) {
			((Resource.Module).Default).Remove(existing);
		}
	};

	_['public'].InstallAsync=async function (args) {
		let name=args.name;
		let problem=_(this).GetInstallError(name);
		if (null!==problem) {
			return problem;
		}
		let existing=((Resource.Module).Default).GetInstance(name);
		let previous=existing?.GetSource();
		let previousValue=globalThis[name];
		let source=args.source;
		if ((args.sourceType==='javascript')||(args.sourceType==='js')||(args.sourceType==='text')) {
			source=new Blob([source], {type: 'text/javascript'});
		}
		try {
			await _(this).ReplaceAsync(name, source, existing);
			(_(this).m_versions).push([name, previous]);
			return name+' loaded. Reversible installations: '+(_(this).m_versions).length+'.';
		}
		catch (error) {
			if (previousValue!==globalThis[name]) {
				if (null!=previous) {
					await _(this).LoadAsync(name, previous);
				}
				else {
					_(this).Unload(name);
				}
			}
			ThrowHelper.Throw(error);
		}
	};

	_['public'].RollbackAsync=async function () {
		let version=(_(this).m_versions).at(-1);
		if (undefined===version) {
			return 'No module installation to restore.';
		}
		let [name, previous]=version;
		_(this).Unload(name);
		if (null!=previous) {
			await _(this).LoadAsync(name, previous);
		}
		(_(this).m_versions).pop();
		return 'Restored '+name+'. Reversible installations: '+(_(this).m_versions).length+'.';
	};

	_['public'].InvokeAsync=async function (methodName, args, input) {
		let parts=(String(methodName)).split('.');
		let target=this.Get(parts[0]);
		return await (target[parts[1]]).call(target, args, input);
	};

	_['protected'].m_versions=null;
});
