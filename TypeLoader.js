var TypeLoader=Function.extend(Object, function () {
	var _=this(TypeLoader);
	TypeLoader=_[TypeLoader];

	function TypeLoader() {
		_['base'].apply(this, arguments);
		_(this).m_versions=[];
	}

	_['protected'].GetModule=function (name) {
		if ((name==='Resource')||(name==='TypeLoader')) {
			return ((Resource.Module).Default).GetInstance(name);
		}
		return ((_(this).m_versions).findLast(x => (x.Module).GetName()===name))?.Module;
	};

	_['public'].GetModules=function () {
		let resource=(Resource.Module).Default;
		let modules=Object.create(null);
		modules['Resource']=resource.GetInstance('Resource');
		modules['TypeLoader']=resource.GetInstance('TypeLoader');
		(_(this).m_versions).forEach(x => {
			let module=x.Module;
			modules[module.GetName()]=module;
		});
		return (resource.GetInstances()).filter(x => !((x!==modules[x.GetName()])||!x.IsLoaded()));
	};

	_['public'].GetNames=function () {
		return (this.GetModules()).map(x => x.GetName());
	};

	_['public'].Register=function (name, value) {
		(_(this).GetModule(name)).SetValue(value);
	};

	_['public'].GetDeclaration=function (name) {
		return (_(this).GetModule(name))?.GetValue();
	};

	_['public'].GetSourceAsync=function (name) {
		return ((Resource.Module).Default).ReadAsync(_(this).GetModule(name)??name);
	};

	_['public'].InitializeAsync=async function () {
		for (let name of ['DrawRectangle', 'Upscale', 'ExecuteScript']) {
			await this.Install({name:name, url:Bundle.SourceUrl(`extensions/${name}.js`)});
		}
	};

	_['public'].Install=async function (args) {
		let name=args.name;
		if ((name==='Resource')||(name==='TypeLoader')) {
			throw new Error(`${name} is loaded by the application and cannot be replaced at runtime.`);
		}
		let url=args.url;
		let source=undefined===url?URL.createObjectURL(new Blob([args.source], {type:'text/javascript'})):undefined;
		try {
			let module=await (Resource.Module).CreateAsync(name, url??source);
			(_(this).m_versions).push(new Version(module, module.GetValue()));
			return module;
		}
		finally {
			URL.revokeObjectURL(source);
		}
	};

	_['public'].Revert=async function () {
		let versions=_(this).m_versions;
		let current=versions.at(-1);
		if (undefined===current) {
			return;
		}
		let name=(current.Module).GetName();
		let previous=versions.findLast((x, i) => !((i===versions.length-1)||((x.Module).GetName()!==name)));
		await _(this).SetDeclarationAsync(name, previous?.Declaration);
		versions.pop();
		return current.Module;
	};

	_['protected'].SetDeclarationAsync=function (name, declaration) {
		let script=document.createElement('script');
		script.Declaration=declaration;
		let url=URL.createObjectURL(new Blob([`var ${name}=(document.currentScript).Declaration;`], {type:'text/javascript'}));
		return new Promise((resolve, reject) => {
			script.onload=resolve;
			script.onerror=() => reject(new Error(`Unable to restore ${name}.`));
			script.src=url;
			(document.head).append(script);
		}).finally(() => {
			script.remove();
			URL.revokeObjectURL(url);
		});
	};

	_['protected'].m_versions=null;

	var Version=Function.extend(Object, function () {
		var _=this(Version);
		Version=_[Version];

		function Version(module, declaration) {
			_['base'].apply(this, arguments);
			this.Module=module;
			this.Declaration=declaration;
		}

		_['public'].Module=null;
		_['public'].Declaration=null;
	});

	TypeLoader.Default=new TypeLoader();
});
